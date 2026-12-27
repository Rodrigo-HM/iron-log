package com.rodrigohm.ironlog;

import android.content.Context;
import android.content.Intent;
import androidx.javascriptengine.JavaScriptIsolate;
import androidx.javascriptengine.JavaScriptSandbox;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Entreno desde el reloj con la app del móvil cerrada. Las cuentas (qué peso
 * toca tras cada serie) son las de siempre, en JavaScript: src/domain/watchBrain.js,
 * empaquetado en assets/public/watch-brain.js. Aquí se ejecutan sin abrir la app,
 * con el motor de JavaScript de Android (androidx.javascriptengine).
 *
 * La cola de acciones no se toca: la app la recoge entera cuando se abra. Si algo
 * falla (o el móvil no tiene ese motor), el reloj sigue con los pesos previstos.
 */
final class WatchBrain {

    private static final String BRAIN = "watch_brain.json"; // rutina, historial y ajustes
    private static final String BASE = "watch_base.json";   // entreno en curso, como lo dejó la app
    private static final int MAX_CHARS = 400_000;           // límite de Android entre procesos (1 MB)

    private static final ScheduledExecutorService io = Executors.newSingleThreadScheduledExecutor();
    private static JavaScriptSandbox sandbox; // solo en `io`

    private WatchBrain() {}

    // ─── Lo que deja la app ─────────────────────────────────────────────

    static void saveBrain(Context ctx, String json) { save(ctx, BRAIN, json); }
    static void saveBase(Context ctx, String json) { save(ctx, BASE, json); }

    private static void save(Context c, String name, String json) {
        Context ctx = c.getApplicationContext();
        io.execute(() -> {
            File f = new File(ctx.getFilesDir(), name);
            if (json == null || json.isEmpty()) {
                f.delete();
                return;
            }
            File tmp = new File(ctx.getFilesDir(), name + ".tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                tmp.delete();
                return;
            }
            tmp.renameTo(f);
        });
    }

    private static String read(InputStream in) throws Exception {
        try (InputStream i = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = i.read(b)) > 0; ) out.write(b, 0, n);
            return out.toString("UTF-8");
        }
    }

    private static String read(Context ctx, String name) {
        try {
            return read(new FileInputStream(new File(ctx.getFilesDir(), name)));
        } catch (Exception e) {
            return null;
        }
    }

    // ─── Tras cada acción del reloj ─────────────────────────────────────

    /** Recalcula lo que queda y se lo manda al reloj. No hace nada con la app abierta. */
    static void update(Context c) {
        Context ctx = c.getApplicationContext();
        io.execute(() -> tryRun(ctx, false));
    }

    /** Con la app abierta pero dormida (móvil bloqueado): si no ha recogido la cola, se calcula aquí. */
    static void updateIfAsleep(Context c) {
        Context ctx = c.getApplicationContext();
        io.schedule(() -> tryRun(ctx, true), 5, TimeUnit.SECONDS);
    }

    private static void tryRun(Context ctx, boolean asleep) {
        // Android puede haber cerrado el motor: se prueba una vez más con uno nuevo.
        for (int i = 0; i < 2; i++) {
            try {
                run(ctx, asleep);
                return;
            } catch (Exception | LinkageError e) {
                closeSandbox();
            }
        }
    }

    /** El entreno ha terminado: se suelta el motor. */
    static void release() { io.execute(WatchBrain::closeSandbox); }

    private static void closeSandbox() {
        if (sandbox == null) return;
        try { sandbox.close(); } catch (Exception ignored) {}
        sandbox = null;
    }

    private static void run(Context ctx, boolean asleep) throws Exception {
        if (WearBridgePlugin.alive() && !asleep) return;
        String brain = read(ctx, BRAIN);
        if (brain == null || !JavaScriptSandbox.isSupported()) return;
        JSONArray queue = WearBridgePlugin.queue(ctx);
        if (queue.length() == 0) return;
        String base = read(ctx, BASE);
        String code = script(read(ctx.getAssets().open("public/watch-brain.js")), brain, queue, base);

        if (sandbox == null) sandbox = JavaScriptSandbox.createConnectedInstanceAsync(ctx).get(15, TimeUnit.SECONDS);
        if (code.length() > MAX_CHARS && !sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_EVALUATE_WITHOUT_TRANSACTION_LIMIT)) return;
        String out;
        try (JavaScriptIsolate isolate = sandbox.createIsolate()) {
            out = isolate.evaluateJavaScriptAsync(code).get(15, TimeUnit.SECONDS);
        }
        JSONObject snap = new JSONObject(out).optJSONObject("snapshot");
        // Si mientras tanto se ha abierto la app o ha llegado otra serie, esto ya no vale.
        if (snap == null || (WearBridgePlugin.alive() && !asleep) || WearBridgePlugin.queue(ctx).length() != queue.length()) return;
        snap.put("ts", System.currentTimeMillis());
        WearBridgePlugin.putSession(ctx, snap.toString());
        updateRestText(ctx, snap);
    }

    /** El programa que se ejecuta: las cuentas y sus datos, y devuelve texto. */
    static String script(String code, String brain, JSONArray queue, String base) {
        // JSON.parse de un texto: los datos nunca se ejecutan como código.
        return code + "\n;JSON.stringify(ironLogBrain.runClosed("
            + "JSON.parse(" + JSONObject.quote(brain) + "),"
            + "JSON.parse(" + JSONObject.quote(queue.toString()) + "),"
            + (base != null ? "JSON.parse(" + JSONObject.quote(base) + ")" : "null") + "));";
    }

    /** El descanso ya ha empezado con el peso previsto: si ha cambiado, se corrige el texto. */
    private static void updateRestText(Context ctx, JSONObject snap) {
        if (!RestTimerService.running) return;
        JSONArray steps = snap.optJSONArray("steps");
        JSONObject next = steps != null ? steps.optJSONObject(0) : null;
        if (next == null) return;
        try {
            ctx.startService(new Intent(ctx, RestTimerService.class)
                .setAction(RestTimerService.ACTION_TEXT)
                .putExtra(RestTimerService.EXTRA_EXERCISE, next.optString("name"))
                .putExtra(RestTimerService.EXTRA_LAST_TEXT, NextSet.text(next)));
        } catch (Exception ignored) {}
    }
}
