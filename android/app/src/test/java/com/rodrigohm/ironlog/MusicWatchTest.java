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
}
