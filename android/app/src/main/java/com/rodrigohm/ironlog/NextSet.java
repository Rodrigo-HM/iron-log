package com.rodrigohm.ironlog;

import android.content.Context;
import com.rodrigohm.ironlog.shared.SetAction;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * La serie que toca, para apuntarla desde la notificación (RestTimerService).
 * Sale de lo mismo que se manda al reloj, y lo apuntado sigue el mismo camino:
 * la cola de WearBridgePlugin, que recoge la app o, si está cerrada, WatchBrain.
 */
final class NextSet {

    private static JSONObject snapshot; // lo último que ha mandado la app (null = sin entreno)
    private static final Map<String, Long> marked = new HashMap<>(); // serie → cuándo se apuntó fuera de la app

    private NextSet() {}

    static synchronized void show(String json) {
        try {
            snapshot = json != null ? new JSONObject(json) : null;
        } catch (JSONException e) {
            snapshot = null;
        }
        if (snapshot == null) marked.clear();
    }

    /** La app ya ha dicho qué series faltan. */
    static synchronized boolean ready() { return snapshot != null; }

    private static String key(String sid, JSONObject s) { return sid + ":" + s.optInt("ex") + ":" + s.optInt("set"); }

    /** Apuntada en el reloj o aquí: no se vuelve a enseñar mientras la app no mande algo más nuevo. */
    static synchronized void done(JSONObject action) { marked.put(key(action.optString("sid"), action), System.currentTimeMillis()); }

    private static List<JSONObject> left(Context ctx) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray steps = snapshot != null ? snapshot.optJSONArray("steps") : null;
        if (steps == null) return out;
        String sid = snapshot.optString("sid");
        List<String> waiting = new ArrayList<>(); // en la cola: la app aún no la tiene
        JSONArray q = WearBridgePlugin.queue(ctx);
        for (int i = 0; i < q.length(); i++) {
            JSONObject a = q.optJSONObject(i);
            if (a != null && "set".equals(a.optString("type"))) waiting.add(key(a.optString("sid"), a));
        }
        for (int i = 0; i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s == null || waiting.contains(key(sid, s))) continue;
            Long at = marked.get(key(sid, s));
            if (at == null || at < snapshot.optLong("ts")) out.add(s);
        }
        return out;
    }

    /** La serie que toca o null. `key` la identifica: un toque que llegue tarde no apunta otra. */
    static synchronized JSONObject step(Context ctx) {
        List<JSONObject> left = left(ctx);
        if (left.isEmpty()) return null;
        try {
            return new JSONObject(left.get(0).toString()).put("key", key(snapshot.optString("sid"), left.get(0)));
        } catch (JSONException e) {
            return null;
        }
    }

    /** La acción de apuntarla; null si `key` ya no es la que toca. */
    static synchronized JSONObject action(Context ctx, String key, String reps, String effort) {
        List<JSONObject> left = left(ctx);
        if (left.isEmpty()) return null;
        String sid = snapshot.optString("sid");
        JSONObject step = left.get(0);
        if (!key(sid, step).equals(key)) return null;
        JSONObject next = left.size() > 1 ? left.get(1) : null;
        try {
            JSONObject a = SetAction.of(WearBridgePlugin.nextId(ctx), sid, step, step.optString("kg"), reps, effort, next, text(next), System.currentTimeMillis());
            // Era la última: aquí no hay para qué descansar.
            if (next == null) a.put("endAt", 0);
            return a;
        } catch (JSONException e) {
            return null;
        }
    }

    /** La aproximación si toca; si no, el objetivo. */
    static String text(JSONObject step) {
        return step == null ? "" : step.has("warmupText") ? step.optString("warmupText") : step.optString("info");
    }
}
