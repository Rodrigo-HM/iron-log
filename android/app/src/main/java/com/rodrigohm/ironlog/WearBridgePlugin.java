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
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Puente entre la web (src/lib/watch.js) y la app del reloj (módulo "wear").
 *  - sync: deja en la capa de datos de Wear OS las series que faltan.
 *  - clear: el entreno se ha guardado o descartado.
 *  - takeActions: series hechas en el reloj que la web aún no ha apuntado.
 *  - status: si hay algún reloj conectado.
 *  - musicStatus / openMusicAccess: permiso para la música en el reloj.
 * Evento hacia la web: "action" (hay acciones nuevas en la cola).
 */
@CapacitorPlugin(name = "WearBridge")
public class WearBridgePlugin extends Plugin {

    static final String SESSION = "/ironlog/session";
    static final String REST = "/ironlog/rest";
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

    static void emitAction() {
        WearBridgePlugin p = instance;
        if (p != null) p.notifyListeners("action", new JSObject(), true);
    }

    // ─── Cola de acciones (la escribe WearListenerService) ──────────────

    static synchronized boolean enqueue(Context ctx, JSONObject action) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long id = action.optLong("id", 0);
        if (id <= prefs.getLong("lastId", 0)) return false; // repetida
        JSONArray q;
        try { q = new JSONArray(prefs.getString("queue", "[]")); } catch (JSONException e) { q = new JSONArray(); }
        q.put(action);
        prefs.edit().putString("queue", q.toString()).putLong("lastId", id).apply();
        return true;
    }

    private static synchronized JSONArray drain(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray q;
        try { q = new JSONArray(prefs.getString("queue", "[]")); } catch (JSONException e) { q = new JSONArray(); }
        prefs.edit().putString("queue", "[]").apply();
        return q;
    }

    // ─── Entreno en marcha en el reloj (para mandar o no la música) ─────

    static boolean sessionOn(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("sessionOn", false);
    }

    private static void setSessionOn(Context ctx, boolean on) {
        if (sessionOn(ctx) == on) return;
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("sessionOn", on).apply();
        MusicListenerService.sessionChanged();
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
        PutDataRequest req = PutDataRequest.create(SESSION);
        req.setData(json.getBytes(StandardCharsets.UTF_8));
        req.setUrgent();
        setSessionOn(getContext(), true);
        Wearable.getDataClient(getContext()).putDataItem(req)
            .addOnSuccessListener(item -> call.resolve())
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    @PluginMethod
    public void clear(PluginCall call) {
        Uri uri = new Uri.Builder().scheme("wear").path(SESSION).build();
        Wearable.getDataClient(getContext()).deleteDataItems(uri);
        Uri rest = new Uri.Builder().scheme("wear").path(REST).build();
        Wearable.getDataClient(getContext()).deleteDataItems(rest);
        MusicListenerService.clear(getContext());
        setSessionOn(getContext(), false);
        call.resolve();
    }

    @PluginMethod
    public void musicStatus(PluginCall call) {
        JSObject res = new JSObject();
        res.put("allowed", MusicListenerService.allowed(getContext()));
        call.resolve(res);
    }

    @PluginMethod
    public void openMusicAccess(PluginCall call) {
        try {
            MusicListenerService.openSettings(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void takeActions(PluginCall call) {
        JSArray arr = new JSArray();
        JSONArray q = drain(getContext());
        for (int i = 0; i < q.length(); i++) {
            JSONObject a = q.optJSONObject(i);
            if (a != null) arr.put(a);
        }
        JSObject res = new JSObject();
        res.put("actions", arr);
        res.put("lastId", getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("lastId", 0));
        call.resolve(res);
    }
}
