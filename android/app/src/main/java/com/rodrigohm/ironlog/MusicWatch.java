package com.rodrigohm.ironlog;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.KeyEvent;
import com.google.android.gms.wearable.Asset;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Música que suena en el móvil → reloj (carátula de fondo y título) y "siguiente
 * canción" desde el reloj. Vale para cualquier app de música. Solo mira y manda
 * algo durante un entreno con reloj.
 *
 * Android deja ver qué suena a quien tiene "Acceso a notificaciones"
 * (MusicListenerService), esté o no ese servicio en marcha: algunos móviles no
 * lo arrancan tras actualizar la app, y por eso aquí no se depende de él.
 */
final class MusicWatch {

    static final String MUSIC = "/ironlog/music";
    private static final int MINI_PX = 40; // va con el título, para que se vea al momento
    private static final int ART_PX = 300;
    private static final long SETTLE_MS = 120; // el título y la carátula llegan por separado

    static long sends = 0; // canciones mandadas (pruebas)
    private static MusicWatch instance; // null = no se está mirando

    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final MediaSessionManager sessions;
    private MediaController current;
    private String lastSent = null; // lo que tiene el reloj ("" = nada)
    private boolean again = false;  // el último envío falló o se ha borrado: se repite aunque no cambie

    private MusicWatch(Context ctx) {
        this.ctx = ctx;
        sessions = ctx.getSystemService(MediaSessionManager.class);
    }

    // ─── Permiso ────────────────────────────────────────────────────────

    private static ComponentName me(Context ctx) { return new ComponentName(ctx, MusicListenerService.class); }

    static boolean allowed(Context ctx) {
        String on = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        if (on == null) return false;
        ComponentName me = me(ctx);
        for (String s : on.split(":")) if (me.equals(ComponentName.unflattenFromString(s))) return true;
        return false;
    }

    static void openSettings(Context ctx) {
        Intent i;
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, me(ctx).flattenToString())
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { ctx.startActivity(i); return; } catch (Exception ignored) {}
        }
        i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }

    // ─── Entreno en marcha o no ─────────────────────────────────────────

    /**
     * Empieza o deja de mirar según haya entreno y permiso. Se llama cada vez que
     * algo puede haber cambiado (sin gastar nada si todo sigue igual).
     */
    static void check(Context context) {
        Context app = context.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() -> {
            boolean want = WearBridgePlugin.sessionOn(app) && allowed(app);
            if (want && instance == null) {
                MusicWatch m = new MusicWatch(app);
                if (m.start()) instance = m;
            } else if (!want && instance != null) {
                instance.stop();
                instance = null;
            } else if (want) {
                instance.pick(); // en cada serie se vuelve a mirar, por si se perdió algo
            }
        });
    }

    private boolean start() {
        try {
            sessions.addOnActiveSessionsChangedListener(onSessions, me(ctx), main);
        } catch (Exception e) {
            return false; // permiso retirado justo ahora
        }
        pick();
        return true;
    }

    private void stop() {
        main.removeCallbacksAndMessages(null);
        sessions.removeOnActiveSessionsChangedListener(onSessions);
        follow(null);
        clear(ctx);
    }

    /** Lo que se ve ahora mismo, para Ajustes: título, "" si no suena nada, null sin permiso. */
    static String playing(Context context) {
        if (!allowed(context)) return null;
        try {
            for (MediaController c : context.getSystemService(MediaSessionManager.class).getActiveSessions(me(context))) {
                if (hasSong(c)) return title(c.getMetadata());
            }
        } catch (Exception ignored) {}
        return "";
    }

    private static String title(MediaMetadata m) {
        return first(m, MediaMetadata.METADATA_KEY_TITLE, MediaMetadata.METADATA_KEY_DISPLAY_TITLE);
    }

    // ─── Siguiente canción (desde el reloj) ─────────────────────────────

    static void next(Context ctx) {
        MusicWatch s = instance;
        MediaController c = s != null ? s.current : null;
        if (c != null) {
            c.getTransportControls().skipToNext();
            return;
        }
        // Sin permiso para ver qué suena: la misma tecla que mandan unos cascos.
        AudioManager am = ctx.getSystemService(AudioManager.class);
        if (am == null || !am.isMusicActive()) return;
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_NEXT));
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_NEXT));
    }

    // ─── Qué suena ──────────────────────────────────────────────────────

    private final MediaSessionManager.OnActiveSessionsChangedListener onSessions = list -> pick();

    private final MediaController.Callback callback = new MediaController.Callback() {
        @Override public void onMetadataChanged(MediaMetadata m) { settle(); }
        @Override public void onPlaybackStateChanged(PlaybackState st) { pick(); }
        @Override public void onSessionDestroyed() { pick(); }
    };

    private static boolean sounding(MediaController c) {
        PlaybackState st = c != null ? c.getPlaybackState() : null;
        if (st == null) return false;
        switch (st.getState()) {
            case PlaybackState.STATE_PLAYING:
            case PlaybackState.STATE_BUFFERING:
            case PlaybackState.STATE_CONNECTING:
            case PlaybackState.STATE_SKIPPING_TO_NEXT:
            case PlaybackState.STATE_SKIPPING_TO_PREVIOUS:
            case PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM:
                return true;
            default:
                return false;
        }
    }

    /** Suena y dice qué canción es. Un vídeo a medio cargar en otra app dice que suena, pero sin título. */
    private static boolean hasSong(MediaController c) {
        MediaMetadata m = sounding(c) ? c.getMetadata() : null;
        return m != null && !title(m).isEmpty();
    }

    /** Se queda con la app que suena; si no suena ninguna, con la que había (en pausa). */
    private void pick() {
        List<MediaController> all;
        try {
            all = sessions.getActiveSessions(me(ctx));
        } catch (Exception e) {
            return;
        }
        if (!hasSong(current)) {
            MediaController found = null;
            for (MediaController c : all) if (hasSong(c)) { found = c; break; }
            if (found != null) {
                follow(found);
            } else if (current != null) {
                boolean alive = false;
                for (MediaController c : all) if (c.getSessionToken().equals(current.getSessionToken())) alive = true;
                if (!alive) follow(null);
            }
        }
        settle();
    }

    private void follow(MediaController c) {
        if (current != null) current.unregisterCallback(callback);
        current = c;
        if (c != null) c.registerCallback(callback, main);
    }

    private final Runnable publish = this::publishNow;

    private void settle() {
        main.removeCallbacks(publish);
        main.postDelayed(publish, SETTLE_MS);
    }

    // ─── Al reloj ───────────────────────────────────────────────────────

    private void publishNow() {
        if (instance != this || !WearBridgePlugin.sessionOn(ctx)) return; // sin entreno no se manda nada
        MediaMetadata m = hasSong(current) ? current.getMetadata() : null;
        if (m == null) {
            if (!"".equals(lastSent)) delete(ctx);
            lastSent = "";
            return;
        }
        String title = title(m);
        String artist = first(m, MediaMetadata.METADATA_KEY_ARTIST, MediaMetadata.METADATA_KEY_ALBUM_ARTIST, MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE);
        Bitmap art = scaled(art(m), ART_PX);
        if (art == null) art = cover(m);
        String key = title + "\n" + artist + "\n" + print(art);
        if (key.equals(lastSent) && !again) return;
        lastSent = key;
        again = false;

        JSONObject j = new JSONObject();
        try {
            j.put("title", title);
            j.put("artist", artist);
            j.put("ts", System.currentTimeMillis());
            if (art != null) j.put("mini", android.util.Base64.encodeToString(jpeg(scaled(art, MINI_PX), 60), android.util.Base64.NO_WRAP));
        } catch (JSONException ignored) {}
        try {
            PutDataRequest req = PutDataRequest.create(MUSIC);
            req.setData(j.toString().getBytes(StandardCharsets.UTF_8));
            if (art != null) {
                req.putAsset("art", Asset.createFromBytes(jpeg(art, 72)));
            }
            req.setUrgent();
            sends++;
            boolean withArt = art != null;
            Wearable.getDataClient(ctx).putDataItem(req)
                .addOnSuccessListener(x -> note(title, withArt, true))
                .addOnFailureListener(e -> { note(title, withArt, false); failed(key); });
        } catch (Exception ignored) {
            // Sin Google Play Services: no hay reloj.
        }
    }

    /** No se ha podido mandar: se repite en la siguiente serie. */
    void failed(String key) {
        if (key.equals(lastSent)) again = true;
    }

    /** Se quita del reloj. Si el entreno sigue, la canción se vuelve a mandar aunque sea la misma. */
    static void clear(Context ctx) {
        delete(ctx);
        new Handler(Looper.getMainLooper()).post(() -> { if (instance != null) instance.again = true; });
    }

    private static void delete(Context ctx) {
        try {
            Wearable.getDataClient(ctx).deleteDataItems(new Uri.Builder().scheme("wear").path(MUSIC).build());
        } catch (Exception ignored) {}
    }

    // ─── Lo último que se mandó (Ajustes) ───────────────────────────────

    private static android.content.SharedPreferences notes(Context ctx) { return ctx.getSharedPreferences("music_watch", Context.MODE_PRIVATE); }

    private void note(String title, boolean art, boolean ok) {
        try {
            notes(ctx).edit().putString("last", new JSONObject()
                .put("title", title).put("art", art).put("ok", ok).put("at", System.currentTimeMillis()).toString()).apply();
        } catch (JSONException ignored) {}
    }

    /** Última canción mandada al reloj: { title, art, ok, at }, o null. */
    static String last(Context ctx) { return notes(ctx).getString("last", null); }

    // ─── Carátula por enlace ────────────────────────────────────────────

    private static final java.util.concurrent.ExecutorService io = java.util.concurrent.Executors.newSingleThreadExecutor();
    private static final int MAX_COVER = 4_000_000; // bytes
    private String coverOf = ""; // enlace pedido
    private Bitmap cover = null;

    /** Algunas apps mandan un enlace en vez de la imagen: se baja aparte y al llegar se vuelve a mandar. */
    private Bitmap cover(MediaMetadata m) {
        String uri = first(m, MediaMetadata.METADATA_KEY_ALBUM_ART_URI, MediaMetadata.METADATA_KEY_ART_URI, MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI);
        if (!uri.equals(coverOf)) {
            coverOf = uri;
            cover = null;
            if (!uri.isEmpty()) io.execute(() -> {
                Bitmap b = scaled(load(ctx, uri), ART_PX);
                if (b != null) main.post(() -> { if (uri.equals(coverOf)) { cover = b; settle(); } });
            });
        }
        return cover;
    }

    private static Bitmap load(Context ctx, String uri) {
        try (java.io.InputStream in = open(ctx, Uri.parse(uri))) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] part = new byte[16_384];
            for (int n; (n = in.read(part)) > 0; ) {
                out.write(part, 0, n);
                if (out.size() > MAX_COVER) return null;
            }
            byte[] all = out.toByteArray();
            android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            android.graphics.BitmapFactory.decodeByteArray(all, 0, all.length, o);
            o.inSampleSize = Math.max(1, Math.min(o.outWidth, o.outHeight) / ART_PX);
            o.inJustDecodeBounds = false;
            return android.graphics.BitmapFactory.decodeByteArray(all, 0, all.length, o);
        } catch (Exception | OutOfMemoryError e) {
            return null; // sin carátula
        }
    }

    private static java.io.InputStream open(Context ctx, Uri u) throws java.io.IOException {
        if ("content".equals(u.getScheme())) return ctx.getContentResolver().openInputStream(u);
        if (!"https".equals(u.getScheme())) return null;
        java.net.URLConnection c = new java.net.URL(u.toString()).openConnection();
        c.setConnectTimeout(8_000);
        c.setReadTimeout(8_000);
        return c.getInputStream();
    }

    private static String first(MediaMetadata m, String... keys) {
        for (String k : keys) {
            CharSequence s = m.getText(k);
            if (s != null && s.length() > 0) return s.toString();
        }
        return "";
    }

    private static byte[] jpeg(Bitmap b, int quality) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (b != null) b.compress(Bitmap.CompressFormat.JPEG, quality, out);
        return out.toByteArray();
    }

    private static Bitmap art(MediaMetadata m) {
        for (String k : new String[] { MediaMetadata.METADATA_KEY_ALBUM_ART, MediaMetadata.METADATA_KEY_ART, MediaMetadata.METADATA_KEY_DISPLAY_ICON }) {
            Bitmap b = m.getBitmap(k);
            if (b != null && b.getWidth() > 0 && b.getHeight() > 0) return b;
        }
        return null;
    }

    /** Cuadrada (recortada al centro) y pequeña: viaja por Bluetooth. */
    private static Bitmap scaled(Bitmap b, int px) {
        if (b == null) return null;
        try {
            if (b.getConfig() == Bitmap.Config.HARDWARE) b = b.copy(Bitmap.Config.ARGB_8888, false);
            int side = Math.min(b.getWidth(), b.getHeight());
            int x = (b.getWidth() - side) / 2, y = (b.getHeight() - side) / 2;
            int to = Math.min(px, side);
            Bitmap out = Bitmap.createBitmap(to, to, Bitmap.Config.ARGB_8888);
            new Canvas(out).drawBitmap(b, new Rect(x, y, x + side, y + side), new Rect(0, 0, to, to), new Paint(Paint.FILTER_BITMAP_FLAG));
            return out;
        } catch (Exception | OutOfMemoryError e) {
            return null;
        }
    }

    /** Huella de la carátula, para no mandar dos veces la misma. */
    private static int print(Bitmap b) {
        if (b == null) return 0;
        int h = 17;
        int step = Math.max(1, b.getWidth() / 12);
        for (int y = 0; y < b.getHeight(); y += step) for (int x = 0; x < b.getWidth(); x += step) h = h * 31 + b.getPixel(x, y);
        return h;
    }
}
