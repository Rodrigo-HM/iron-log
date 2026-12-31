package com.rodrigohm.ironlog.wear;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.DataItemAsset;
import com.google.android.gms.wearable.DataItemBuffer;
import com.google.android.gms.wearable.Wearable;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/**
 * Lo que suena en el móvil (lo manda MusicListenerService solo durante un
 * entreno): título, artista y carátula. Sin música, `on()` es false y el fondo
 * es negro. No se guarda: al abrir la app se vuelve a leer.
 */
final class Music {

    interface Listener { void onMusic(); }

    private static final Handler main = new Handler(Looper.getMainLooper());
    static final ExecutorService io = Executors.newSingleThreadExecutor();

    // Solo se tocan en el hilo principal.
    private static Listener listener;
    private static boolean on = false;
    private static String title = "";
    private static String artist = "";
    private static Bitmap art = null;

    private Music() {}

    static void listen(Listener l) { listener = l; }
    static boolean on() { return on; }
    static String title() { return title; }
    static String artist() { return artist; }
    static Bitmap art() { return on ? art : null; }

    /** `info` null = no suena nada. */
    static void set(JSONObject info, Bitmap cover) {
        main.post(() -> {
            on = info != null;
            title = on ? info.optString("title") : "";
            artist = on ? info.optString("artist") : "";
            art = on ? cover : null;
            if (listener != null) listener.onMusic();
        });
    }

    /** Lee lo que mandó el móvil. false: no se ha podido del todo. */
    interface Source { boolean read(Context ctx); }
    static Source source = Music::read;

    static final int RETRIES = 4;
    private static final long RETRY_MS = 2_000;
    private static Runnable retry = () -> {};

    /** Vuelve a leer lo último que mandó el móvil (o que ya no hay nada). */
    static void refresh(Context c) { refresh(c.getApplicationContext(), RETRIES); }

    private static void refresh(Context ctx, int left) {
        io.execute(() -> {
            boolean ok = source.read(ctx);
            main.post(() -> {
                main.removeCallbacks(retry);
                if (ok || left == 0) return;
                // Recién desbloqueado puede no contestar aún: se repite, solo si se está viendo.
                retry = () -> { if (MainActivity.visible) refresh(ctx, left - 1); };
                main.postDelayed(retry, RETRY_MS);
            });
        });
    }

    private static boolean read(Context ctx) {
        DataItemBuffer buf = null;
        try {
            buf = Tasks.await(Wearable.getDataClient(ctx).getDataItems(
                new Uri.Builder().scheme("wear").path(PhoneLink.MUSIC).build()), 10, TimeUnit.SECONDS);
            JSONObject best = null;
            DataItemAsset asset = null;
            for (DataItem item : buf) {
                if (item.getUri() == null || !PhoneLink.MUSIC.equals(item.getUri().getPath())) continue;
                JSONObject j = PhoneLink.json(item);
                if (j == null || (best != null && best.optLong("ts") >= j.optLong("ts"))) continue;
                best = j;
                asset = item.getAssets().get("art");
            }
            // La miniatura va con el título: se ve ya, mientras llega la carátula.
            Bitmap mini = mini(best);
            set(best, mini);
            Bitmap cover = load(ctx, asset);
            if (cover != null) set(best, cover);
            return cover != null || asset == null;
        } catch (Exception e) {
            return false; // Móvil lejos o sin Google Play Services: se queda como estaba.
        } finally {
            if (buf != null) buf.release();
        }
    }

    static Bitmap mini(JSONObject info) {
        String s = info != null ? info.optString("mini") : "";
        if (s.isEmpty()) return null;
        try {
            byte[] b = android.util.Base64.decode(s, android.util.Base64.NO_WRAP);
            return BitmapFactory.decodeByteArray(b, 0, b.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static Bitmap load(Context ctx, DataItemAsset asset) {
        if (asset == null) return null;
        try (InputStream in = Tasks.await(Wearable.getDataClient(ctx).getFdForAsset(asset), 10, TimeUnit.SECONDS).getInputStream()) {
            return in != null ? BitmapFactory.decodeStream(in) : null;
        } catch (Exception e) {
            return null; // sin carátula: fondo negro, pero se puede pasar canción
        }
    }
}
