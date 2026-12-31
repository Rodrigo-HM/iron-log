package com.rodrigohm.ironlog;

import static org.junit.Assert.*;

import android.content.Context;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSession;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.provider.Settings;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.util.ReflectionHelpers;

/** La música se mira con permiso y entreno, aunque Android no haya arrancado el servicio. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class MusicWatchTest {

    private static MusicWatch running() {
        ShadowLooper.idleMainLooper(1, java.util.concurrent.TimeUnit.SECONDS);
        return ReflectionHelpers.getStaticField(MusicWatch.class, "instance");
    }

    private static String sent() { return ReflectionHelpers.getField(running(), "lastSent"); }

    @Test
    public void musica() {
        Context c = RuntimeEnvironment.getApplication();
        MediaSession ms = new MediaSession(c, "t");
        MediaController mc = ms.getController();
        org.robolectric.shadows.ShadowMediaController sh = org.robolectric.shadow.api.Shadow.extract(mc);
        sh.setPlaybackState(new PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, 0, 1).build());
        sh.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, "Uno").putString(MediaMetadata.METADATA_KEY_ARTIST, "A").build());
        ((org.robolectric.shadows.ShadowMediaSessionManager) org.robolectric.shadow.api.Shadow.extract(c.getSystemService(MediaSessionManager.class))).addController(mc);

        // Entreno sin permiso: nada.
        WearBridgePlugin.setSessionOn(c, true);
        assertNull(running());
        assertNull(MusicWatch.playing(c));

        // Permiso dado, sin que arranque el servicio: en la siguiente serie ya se mira.
        Settings.Secure.putString(c.getContentResolver(), "enabled_notification_listeners", "x/y:com.rodrigohm.ironlog/com.rodrigohm.ironlog.MusicListenerService".replace("com.rodrigohm.ironlog/", c.getPackageName() + "/"));
        assertEquals("Uno", MusicWatch.playing(c));
        MusicWatch.check(c);
        assertNotNull(running());
        assertTrue(sent(), sent().startsWith("Uno\nA"));
        MusicWatch same = running();
        MusicWatch.check(c);
        assertSame(same, running());

        // Cambia la canción y luego se pausa.
        MediaMetadata dos = new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, "Dos").build();
        sh.setMetadata(dos);
        sh.executeOnMetadataChanged(dos);
        assertNotNull(running());
        assertTrue(sent(), sent().startsWith("Dos\n"));
        PlaybackState pausa = new PlaybackState.Builder().setState(PlaybackState.STATE_PAUSED, 0, 0).build();
        sh.setPlaybackState(pausa);
        sh.executeOnPlaybackStateChanged(pausa);
        assertNotNull(running());
        assertEquals("", sent());
        assertEquals("", MusicWatch.playing(c));

        // Fin del entreno: deja de mirar.
        WearBridgePlugin.setSessionOn(c, false);
        assertNull(running());
        // Entreno nuevo: otra vez.
        WearBridgePlugin.setSessionOn(c, true);
        assertNotNull(running());
        // Permiso retirado.
        Settings.Secure.putString(c.getContentResolver(), "enabled_notification_listeners", "");
        MusicWatch.check(c);
        assertNull(running());
    }

    // ─── Entrenos enteros sin canción en el reloj (Rodrigo, 31/12/2026) ───

    private final Context c = RuntimeEnvironment.getApplication();

    private MediaController app(String title, int state) {
        MediaController mc = new MediaSession(c, "t" + title).getController();
        org.robolectric.shadows.ShadowMediaController sh = org.robolectric.shadow.api.Shadow.extract(mc);
        sh.setPlaybackState(new PlaybackState.Builder().setState(state, 0, 1).build());
        if (title != null) sh.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title).build());
        ((org.robolectric.shadows.ShadowMediaSessionManager) org.robolectric.shadow.api.Shadow.extract(c.getSystemService(MediaSessionManager.class))).addController(mc);
        return mc;
    }

    private void entreno() {
        Settings.Secure.putString(c.getContentResolver(), "enabled_notification_listeners", c.getPackageName() + "/com.rodrigohm.ironlog.MusicListenerService");
        WearBridgePlugin.setSessionOn(c, true);
        assertNotNull(running());
    }

    @org.junit.After
    public void acaba() {
        WearBridgePlugin.setSessionOn(c, false);
        running();
    }

    /** Otra app dice que suena, pero sin canción: no tapa a la que sí la tiene. */
    @Test
    public void otraAppSinCancionNoTapaLaMusica() {
        app(null, PlaybackState.STATE_BUFFERING);
        app("Uno", PlaybackState.STATE_PLAYING);
        entreno();
        assertTrue(sent(), sent().startsWith("Uno"));
        assertEquals("Uno", MusicWatch.playing(c));
    }

    /** Se quita del reloj y el entreno sigue: se vuelve a mandar, aunque sea la misma canción. */
    @Test
    public void siSeBorraDelRelojSeVuelveAMandar() {
        app("Uno", PlaybackState.STATE_PLAYING);
        entreno();
        long before = MusicWatch.sends;
        // La app limpia al abrirse y sigue el entreno, antes de que le toque el turno a la música.
        WearBridgePlugin.endSession(c);
        WearBridgePlugin.setSessionOn(c, true);
        assertNotNull(running());
        assertEquals(before + 1, MusicWatch.sends);
    }

    /** Si el envío falla, se repite en la siguiente serie. */
    @Test
    public void siFallaElEnvioSeRepite() {
        app("Uno", PlaybackState.STATE_PLAYING);
        entreno();
        long before = MusicWatch.sends;
        running().failed(sent());
        MusicWatch.check(c);
        assertNotNull(running());
        assertEquals(before + 1, MusicWatch.sends);
    }

    /** La carátula llega como enlace: primero va el título y después, con la imagen. */
    @Test
    public void caratulaPorEnlace() throws Exception {
        android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(400, 400, android.graphics.Bitmap.Config.ARGB_8888);
        java.io.ByteArrayOutputStream png = new java.io.ByteArrayOutputStream();
        b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, png);
        android.net.Uri uri = android.net.Uri.parse("content://musica/caratula");
        ((org.robolectric.shadows.ShadowContentResolver) org.robolectric.shadow.api.Shadow.extract(c.getContentResolver())).registerInputStream(uri, new java.io.ByteArrayInputStream(png.toByteArray()));

        MediaController mc = app("Uno", PlaybackState.STATE_PLAYING);
        ((org.robolectric.shadows.ShadowMediaController) org.robolectric.shadow.api.Shadow.extract(mc)).setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, "Uno").putString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI, uri.toString()).build());
        long before = MusicWatch.sends;
        entreno();
        String sinImagen = sent();
        java.util.concurrent.ExecutorService io = ReflectionHelpers.getStaticField(MusicWatch.class, "io");
        io.submit(() -> {}).get();
        assertNotNull(running());
        assertEquals(before + 2, MusicWatch.sends);
        assertNotEquals(sinImagen, sent());
    }
}
