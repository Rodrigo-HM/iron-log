package com.rodrigohm.ironlog;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Puente entre la web (src/adapters/watch.js) y la app del reloj (módulo "wear").
 *  - sync: deja en la capa de datos de Wear OS las series que faltan (y en la notificación, la que toca).
 *  - clear: el entreno se ha guardado o descartado.
 *  - takeActions: series hechas en el reloj o en la notificación que la web aún no ha apuntado.
 *  - menu: los días de la rutina ya preparados, para empezar desde el reloj.
 *  - takeStart: entrenos empezados en el reloj que la web aún no tiene.
 *  - status: si hay algún reloj conectado.
 *  - musicStatus / openMusicAccess: permiso para la música en el reloj.
 * Evento hacia la web: "action" (hay acciones nuevas en la cola).
 */
@CapacitorPlugin(name = "WearBridge")
public class WearBridgePlugin extends Plugin {

    static final String SESSION = "/ironlog/session";
    static final String REST = "/ironlog/rest";
    static final String MENU = "/ironlog/menu";
    static final String ACTION = "/ironlog/action/";
    private static final String PREFS = "ironlog_wear";

    private static WearBridgePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    /** La app está abierta (aunque sea en segundo plano): las cuentas las hace ella. */
    static boolean alive() { return instance != null; }

    static void emitAction() {
        WearBridgePlugin p = instance;
        if (p != null) p.notifyListeners("action", new JSObject(), true);
    }

    // ─── Cola de acciones (la escribe WearListenerService) ──────────────

    /**
     * Apunta una acción del reloj. false si ya se tenía. Al reconectar pueden
     * llegar varias a la vez y desordenadas: se colocan por su número.
     */
    static synchronized boolean enqueue(Context ctx, JSONObject action) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long id = action.optLong("id", 0);
        long last = prefs.getLong("lastId", 0);
        JSONArray seen;
        try { seen = new JSONArray(prefs.getString("seen", "[]")); } catch (JSONException e) { seen = new JSONArray(); }
        if (id <= 0 || id == last) return false;
        for (int i = 0; i < seen.length(); i++) if (seen.optLong(i) == id) return false;
        JSONArray keep = new JSONArray();
        for (int i = Math.max(0, seen.length() - 299); i < seen.length(); i++) keep.put(seen.optLong(i));
        keep.put(id);

        JSONArray q = queue(ctx);
        JSONArray out = new JSONArray();
        boolean placed = false;
        for (int i = 0; i < q.length(); i++) {
            JSONObject a = q.optJSONObject(i);
            if (a == null) continue;
            if (!placed && a.optLong("id") > id) {
                out.put(action);
                placed = true;
            }
            out.put(a);
        }
        if (!placed) out.put(action);
        prefs.edit().putString("queue", out.toString()).putString("seen", keep.toString()).putLong("lastId", Math.max(last, id)).apply();
        return true;
    }

    static synchronized JSONArray queue(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try { return new JSONArray(prefs.getString("queue", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    /** Número para una acción hecha en el móvil (la notificación): detrás de las que ya hay. */
    static synchronized long nextId(Context ctx) {
        return Math.max(System.currentTimeMillis(), ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("lastId", 0) + 1);
    }

    /** Posición del primer "empezar" de la cola, o -1. */
    private static int startAt(JSONArray q) {
        for (int i = 0; i < q.length(); i++) {
            JSONObject a = q.optJSONObject(i);
            if (a != null && "start".equals(a.optString("type"))) return i;
        }
        return -1;
    }

    /** Saca de la cola las acciones [from, to) y deja las demás. */
    private static JSArray cut(Context ctx, JSONArray q, int from, int to) {
        JSArray out = new JSArray();
        JSONArray keep = new JSONArray();
        for (int i = 0; i < q.length(); i++) {
            JSONObject a = q.optJSONObject(i);
            if (a == null) continue;
            if (i >= from && i < to) out.put(a);
            else keep.put(a);
        }
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("queue", keep.toString()).apply();
        return out;
    }

    // ─── Entreno en marcha en el reloj (para mandar o no la música) ─────

    static boolean sessionOn(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("sessionOn", false);
    }

    static void setSessionOn(Context ctx, boolean on) {
        if (sessionOn(ctx) != on) ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("sessionOn", on).apply();
        MusicWatch.check(ctx);
    }

    // ─── Métodos para la web ────────────────────────────────────────────

    @PluginMethod
    public void status(PluginCall call) {
        Wearable.getNodeClient(getContext()).getConnectedNodes()
            .addOnSuccessListener(nodes -> {
                JSObject res = new JSObject();
                res.put("nodes", nodes.size());
                if (!nodes.isEmpty()) res.put("name", nodes.get(0).getDisplayName());
                call.resolve(res);
            })
            .addOnFailureListener(e -> {
                // Sin Google Play Services o sin app de relojes.
                JSObject res = new JSObject();
                res.put("nodes", 0);
                res.put("error", e.getMessage());
                call.resolve(res);
            });
    }

    @PluginMethod
    public void sync(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json requerido");
            return;
        }
        setSessionOn(getContext(), true);
        WatchBrain.saveBase(getContext(), call.getString("base"));
        putSession(getContext(), json)
            .addOnSuccessListener(item -> call.resolve())
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    @PluginMethod
    public void clear(PluginCall call) {
        endSession(getContext());
        call.resolve();
    }

    private static Task<DataItem> put(Context ctx, String path, String json) {
        PutDataRequest req = PutDataRequest.create(path);
        req.setData(json.getBytes(StandardCharsets.UTF_8));
        req.setUrgent();
        return Wearable.getDataClient(ctx).putDataItem(req);
    }

    /** Las series que faltan, para el reloj y para la notificación. */
    static Task<DataItem> putSession(Context ctx, String json) {
        NextSet.show(json);
        RestTimerService.refresh(ctx);
        return put(ctx, SESSION, json);
    }

    /** El entreno ha terminado (o se ha descartado): el reloj vuelve al menú. */
    static void endSession(Context ctx) {
        NextSet.show(null);
        WatchBrain.saveBase(ctx, null);
        Wearable.getDataClient(ctx).deleteDataItems(new Uri.Builder().scheme("wear").path(SESSION).build());
        Wearable.getDataClient(ctx).deleteDataItems(new Uri.Builder().scheme("wear").path(REST).build());
        MusicWatch.clear(ctx);
        setSessionOn(ctx, false);
        RestTimerService.session(ctx, false); // y se va el aviso "Entreno en curso"
    }

    @PluginMethod
    public void menu(PluginCall call) {
        String json = call.getString("json");
        WatchBrain.saveBrain(getContext(), call.getString("brain"));
        if (json == null) {
            Wearable.getDataClient(getContext()).deleteDataItems(new Uri.Builder().scheme("wear").path(MENU).build());
            call.resolve();
            return;
        }
        put(getContext(), MENU, stamped(getContext(), json))
            .addOnSuccessListener(item -> call.resolve())
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    /** Añade al menú la versión de la app y hasta qué acción del reloj está todo resuelto. */
    static String stamped(Context ctx, String json) {
        try {
            JSONObject menu = new JSONObject(json);
            menu.put("app", ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionCode);
            boolean settled = !sessionOn(ctx) && queue(ctx).length() == 0;
            if (settled) menu.put("ack", ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("lastId", 0));
            return menu.toString();
        } catch (JSONException | android.content.pm.PackageManager.NameNotFoundException e) {
            return json;
        }
    }

    @PluginMethod
    public void musicStatus(PluginCall call) {
        JSObject res = new JSObject();
        String playing = MusicWatch.playing(getContext());
        res.put("allowed", playing != null);
        res.put("playing", playing);
        res.put("last", MusicWatch.last(getContext()));
        MusicWatch.check(getContext());
        call.resolve(res);
    }

    @PluginMethod
    public void openMusicAccess(PluginCall call) {
        try {
            MusicWatch.openSettings(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    /** Las series del entreno abierto en la web; se para en el siguiente "empezar". */
    @PluginMethod
    public void takeActions(PluginCall call) {
        Context ctx = getContext();
        JSObject res = new JSObject();
        synchronized (WearBridgePlugin.class) {
            JSONArray q = queue(ctx);
            int start = startAt(q);
            long lastId = start < 0
                ? ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("lastId", 0)
                : q.optJSONObject(start).optLong("id") - 1;
            res.put("actions", cut(ctx, q, 0, start < 0 ? q.length() : start));
            res.put("lastId", lastId);
        }
        call.resolve(res);
    }

    /** Desde el primer "empezar" hasta el final; con `all`, la cola entera. */
    @PluginMethod
    public void takeStart(PluginCall call) {
        if (!Boolean.TRUE.equals(call.getBoolean("all", false))) {
            resolveStart(call, false);
            return;
        }
        // Al abrir la app: también lo que Android no llegó a entregar (app parada).
        try {
            WearListenerService.sweep(getContext(), () -> resolveStart(call, true));
        } catch (Exception e) {
            resolveStart(call, true); // sin Google Play Services
        }
    }

    private void resolveStart(PluginCall call, boolean all) {
        JSObject res = new JSObject();
        synchronized (WearBridgePlugin.class) {
            JSONArray q = queue(getContext());
            int from = all ? 0 : startAt(q);
            res.put("actions", from < 0 ? new JSArray() : cut(getContext(), q, from, q.length()));
        }
        call.resolve(res);
    }
}
