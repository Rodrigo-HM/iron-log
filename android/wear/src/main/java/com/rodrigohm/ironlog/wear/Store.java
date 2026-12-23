package com.rodrigohm.ironlog.wear;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Estado del reloj. La sesión la manda el móvil (lista de series que faltan,
 * en orden, con el peso y las reps propuestos). El reloj apunta las series
 * que se hacen aquí como "pendientes" hasta que el móvil confirma que las ha
 * guardado (campo "ack" de la sesión), y lleva su propia cuenta atrás del
 * descanso para poder vibrar aunque el móvil no responda.
 *
 * Todo se guarda en SharedPreferences: Wear OS puede cerrar la app cuando
 * quiera y el estado tiene que sobrevivir.
 */
final class Store {

    interface Listener { void onChange(); }

    private static Store instance;

    static synchronized Store get(Context ctx) {
        if (instance == null) instance = new Store(ctx.getApplicationContext());
        return instance;
    }

    private final Context ctx;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Listener> listeners = new ArrayList<>();

    private JSONObject snapshot;   // null = no hay sesión en el móvil
    private JSONArray pending;     // acciones aún no confirmadas por el móvil
    private JSONObject rest;       // {endAt, total, ts, exercise, setText, lastText} o null
    private String finishing;      // sid del entreno terminado desde el reloj, hasta que el móvil lo guarde

    private Store(Context ctx) {
        this.ctx = ctx;
        this.prefs = ctx.getSharedPreferences("ironlog_watch", Context.MODE_PRIVATE);
        snapshot = parse(prefs.getString("snapshot", null));
        JSONArray p = null;
        try { p = new JSONArray(prefs.getString("pending", "[]")); } catch (JSONException ignored) {}
        pending = p != null ? p : new JSONArray();
        rest = parse(prefs.getString("rest", null));
        finishing = prefs.getString("finishing", null);
    }

    private static JSONObject parse(String s) {
        if (s == null) return null;
        try { return new JSONObject(s); } catch (JSONException e) { return null; }
    }

    // ─── Suscripción ────────────────────────────────────────────────────

    void addListener(Listener l) { synchronized (listeners) { listeners.add(l); } }
    void removeListener(Listener l) { synchronized (listeners) { listeners.remove(l); } }

    private void changed() {
        SharedPreferences.Editor e = prefs.edit();
        e.putString("snapshot", snapshot != null ? snapshot.toString() : null);
        e.putString("pending", pending.toString());
        e.putString("rest", rest != null ? rest.toString() : null);
        e.putString("finishing", finishing);
        e.apply();
        main.post(() -> {
            List<Listener> copy;
            synchronized (listeners) { copy = new ArrayList<>(listeners); }
            for (Listener l : copy) l.onChange();
        });
        Ongoing.update(ctx, this);
    }

    // ─── Lectura ────────────────────────────────────────────────────────

    synchronized boolean hasSession() { return snapshot != null; }

    synchronized String title() { return snapshot != null ? snapshot.optString("title", "") : ""; }

    /** Series que faltan, en el orden en que tocan, quitando las ya hechas en el reloj. */
    synchronized List<JSONObject> steps() {
        List<JSONObject> out = new ArrayList<>();
        if (snapshot == null) return out;
        JSONArray s = snapshot.optJSONArray("steps");
        if (s == null) return out;
        for (int i = 0; i < s.length(); i++) {
            JSONObject st = s.optJSONObject(i);
            if (st != null && !isPendingDone(st.optInt("ex"), st.optInt("set"))) out.add(st);
        }
        return out;
    }

    private boolean isPendingDone(int ex, int set) {
        for (int i = 0; i < pending.length(); i++) {
            JSONObject a = pending.optJSONObject(i);
            if (a != null && "set".equals(a.optString("type")) && a.optInt("ex") == ex && a.optInt("set") == set) return true;
        }
        return false;
    }

    /** Aproximación que falta antes de esa serie ([{kg, reps}] ya en texto) o null. */
    synchronized JSONArray warmup(JSONObject step) {
        JSONArray w = step.optJSONArray("warmup");
        if (w == null || w.length() == 0) return null;
        for (int i = 0; i < pending.length(); i++) {
            JSONObject a = pending.optJSONObject(i);
            if (a != null && a.optInt("ex", -1) == step.optInt("ex")) return null; // hecha, o ya con series
        }
        return w;
    }

    /** Lo que se enseña en el descanso: la aproximación si toca; si no, el objetivo. */
    private String nextText(JSONObject step) {
        return warmup(step) != null ? step.optString("warmupText") : step.optString("info");
    }

    synchronized int doneCount() {
        if (snapshot == null) return 0;
        int n = snapshot.optInt("done", 0);
        for (int i = 0; i < pending.length(); i++) {
            JSONObject a = pending.optJSONObject(i);
            if (a != null && "set".equals(a.optString("type"))) n++;
        }
        return n;
    }

    /** Se pulsó "Terminar" y el móvil aún no ha guardado el entreno. */
    synchronized boolean isFinishing() {
        return snapshot != null && finishing != null && finishing.equals(snapshot.optString("sid"));
    }

    synchronized int totalCount() { return snapshot != null ? snapshot.optInt("total", 0) : 0; }

    /** Descanso en curso o null. */
    synchronized JSONObject rest() {
        if (rest == null) return null;
        if (rest.optLong("endAt", 0) <= System.currentTimeMillis() - 1000) return null;
        return rest;
    }

    // ─── Desde el móvil ─────────────────────────────────────────────────

    synchronized void onSnapshot(JSONObject snap) {
        if (snap == null) {
            snapshot = null;
            pending = new JSONArray();
            rest = null;
            finishing = null;
            RestAlarm.cancel(ctx);
            changed();
            return;
        }
        String sid = snap.optString("sid");
        if (snapshot != null && !sid.equals(snapshot.optString("sid"))) {
            // Sesión nueva: lo pendiente era de la anterior.
            pending = new JSONArray();
        }
        if (finishing != null && !finishing.equals(sid)) finishing = null;
        long ack = snap.optLong("ack", 0);
        JSONArray keep = new JSONArray();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject a = pending.optJSONObject(i);
            if (a != null && a.optLong("id") > ack && sid.equals(a.optString("sid"))) keep.put(a);
        }
        pending = keep;
        snapshot = snap;
        changed();
    }

    /** Descanso tal y como lo lleva el móvil (al empezar, al sumar 30 s, al saltarlo...). */
    synchronized void onPhoneRest(JSONObject r) {
        if (r == null) return;
        long ts = r.optLong("ts", 0);
        if (rest != null && rest.optLong("ts", 0) > ts) return; // ya hay algo más nuevo
        long endAt = r.optLong("endAt", 0);
        String reason = r.optString("reason", "");
        if (endAt <= 0) {
            if (rest == null) return;
            // "finished": la alarma del reloj suena a la vez; no se toca.
            if (!"finished".equals(reason)) RestAlarm.cancel(ctx);
            rest = null;
        } else {
            JSONObject n = new JSONObject();
            try {
                n.put("endAt", endAt);
                n.put("total", r.optLong("total", endAt - System.currentTimeMillis()));
                n.put("ts", ts);
                n.put("exercise", r.optString("exercise", rest != null ? rest.optString("exercise") : ""));
                n.put("setText", r.optString("setText", rest != null ? rest.optString("setText") : ""));
                n.put("lastText", r.optString("lastText", rest != null ? rest.optString("lastText") : ""));
            } catch (JSONException ignored) {}
            rest = n;
            RestAlarm.schedule(ctx, endAt);
        }
        changed();
    }

    // ─── Desde el reloj ─────────────────────────────────────────────────

    /** Serie hecha en el reloj. Devuelve true si empieza un descanso. */
    synchronized boolean completeSet(JSONObject step, String kg, String reps, String effort) {
        if (snapshot == null) return false;
        long now = System.currentTimeMillis();
        long id = Math.max(now, lastId() + 1);
        int restSec = step.optInt("rest", 0);
        int extra = restSec > 0 ? extraRest(step, reps, effort) : 0;
        restSec += extra;
        // Mismo texto que extraLabel() en src/lib/live.js.
        String why = extra > 0 ? "+" + extra + " s: al límite · " : "";
        long endAt = restSec > 0 ? now + restSec * 1000L : 0;

        // Lo siguiente, para el texto del descanso (aquí y en el móvil).
        JSONObject next = null;
        List<JSONObject> left = steps();
        for (JSONObject st : left) {
            if (st.optInt("ex") == step.optInt("ex") && st.optInt("set") == step.optInt("set")) continue;
            next = st;
            break;
        }

        JSONObject a = new JSONObject();
        try {
            a.put("id", id);
            a.put("sid", snapshot.optString("sid"));
            a.put("type", "set");
            a.put("ex", step.optInt("ex"));
            a.put("set", step.optInt("set"));
            a.put("kg", kg);
            a.put("reps", reps);
            if (effort != null) a.put("effort", effort);
            a.put("at", now);
            a.put("rest", restSec);
            if (extra > 0) a.put("extra", extra);
            a.put("endAt", endAt);
            if (next != null) {
                JSONObject n = new JSONObject();
                n.put("exercise", next.optString("name"));
                n.put("setText", why + next.optString("setText"));
                n.put("lastText", nextText(next));
                a.put("next", n);
            }
        } catch (JSONException ignored) {}
        pending.put(a);

        if (endAt > 0) {
            JSONObject r = new JSONObject();
            try {
                r.put("endAt", endAt);
                r.put("total", restSec * 1000L);
                r.put("ts", now);
                r.put("exercise", next != null ? next.optString("name") : "");
                r.put("setText", next != null ? why + next.optString("setText") : "");
                r.put("lastText", next != null ? nextText(next) : "");
            } catch (JSONException ignored) {}
            rest = r;
            RestAlarm.schedule(ctx, endAt);
        } else {
            rest = null;
            RestAlarm.cancel(ctx);
        }
        PhoneLink.send(ctx, a);
        changed();
        return endAt > 0;
    }

    /** Aproximación hecha en el reloj: pasa a la serie 1 y desaparece también en el móvil. */
    synchronized void completeWarmup(JSONObject step) {
        if (snapshot == null) return;
        long now = System.currentTimeMillis();
        JSONObject a = new JSONObject();
        try {
            a.put("id", Math.max(now, lastId() + 1));
            a.put("sid", snapshot.optString("sid"));
            a.put("type", "warmup");
            a.put("ex", step.optInt("ex"));
            a.put("at", now);
        } catch (JSONException ignored) {}
        pending.put(a);
        PhoneLink.send(ctx, a);
        changed();
    }

    /**
     * Segundos que se suman al descanso si la serie ha ido Al límite y quedan más.
     * Los manda el móvil ("limitRest": {sec, minReps}); da igual el peso.
     */
    private static int extraRest(JSONObject step, String reps, String effort) {
        JSONObject l = step.optJSONObject("limitRest");
        if (l == null || !"limit".equals(effort)) return 0;
        try {
            double r = Double.parseDouble(reps.replace(',', '.'));
            return r >= l.optInt("minReps", 99) ? l.optInt("sec", 0) : 0;
        } catch (NumberFormatException | NullPointerException e) {
            return 0;
        }
    }

    /** −30 s, +30 s o saltar el descanso. */
    synchronized void restAction(String op) {
        long now = System.currentTimeMillis();
        if (rest != null) {
            long endAt = rest.optLong("endAt", 0);
            if ("add30".equals(op)) endAt += 30_000;
            else if ("sub30".equals(op)) endAt = Math.max(now + 1_000, endAt - 30_000);
            if ("skip".equals(op)) {
                rest = null;
                RestAlarm.cancel(ctx);
            } else {
                try {
                    rest.put("endAt", endAt);
                    rest.put("total", Math.max(rest.optLong("total", 0), endAt - now));
                    rest.put("ts", now);
                } catch (JSONException ignored) {}
                RestAlarm.schedule(ctx, endAt);
            }
        }
        if (snapshot != null) {
            JSONObject a = new JSONObject();
            try {
                a.put("id", Math.max(now, lastId() + 1));
                a.put("sid", snapshot.optString("sid"));
                a.put("type", "rest");
                a.put("op", op);
                a.put("at", now);
            } catch (JSONException ignored) {}
            // Las acciones de descanso no esperan confirmación: no se guardan.
            PhoneLink.send(ctx, a);
        }
        changed();
    }

    /**
     * "Terminar" en el reloj: el móvil guarda el entreno con las series hechas
     * (como su botón Terminar) y el diario queda pendiente en el móvil. El
     * reloj enseña "Guardando…" hasta que el móvil borra la sesión.
     */
    synchronized void finishSession() {
        if (snapshot == null) return;
        long now = System.currentTimeMillis();
        String sid = snapshot.optString("sid");
        JSONObject a = new JSONObject();
        try {
            a.put("id", Math.max(now, lastId() + 1));
            a.put("sid", sid);
            a.put("type", "finish");
            a.put("at", now);
        } catch (JSONException ignored) {}
        finishing = sid;
        rest = null;
        RestAlarm.cancel(ctx);
        PhoneLink.send(ctx, a);
        changed();
    }

    /** Siguiente canción en el móvil. Como el descanso, no espera confirmación. */
    synchronized void nextSong() {
        if (snapshot == null) return;
        long now = System.currentTimeMillis();
        JSONObject a = new JSONObject();
        try {
            a.put("id", Math.max(now, lastId() + 1));
            a.put("sid", snapshot.optString("sid"));
            a.put("type", "music");
            a.put("op", "next");
            a.put("at", now);
        } catch (JSONException ignored) {}
        PhoneLink.send(ctx, a);
    }

    /** La alarma del reloj ha sonado. */
    synchronized void restFinished(long endAt) {
        if (rest != null && Math.abs(rest.optLong("endAt", 0) - endAt) < 1500) {
            rest = null;
            changed();
        }
    }

    private long lastId() {
        long m = prefs.getLong("lastId", 0);
        for (int i = 0; i < pending.length(); i++) {
            JSONObject a = pending.optJSONObject(i);
            if (a != null) m = Math.max(m, a.optLong("id"));
        }
        prefs.edit().putLong("lastId", m + 1).apply();
        return m;
    }
}
