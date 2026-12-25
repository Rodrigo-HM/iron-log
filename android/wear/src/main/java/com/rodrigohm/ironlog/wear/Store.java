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
    private JSONObject menu;       // días de la rutina listos para empezar (o null)
    private JSONObject local;      // entreno empezado aquí: {sid, id, adopted, endId}
    private JSONObject lastDone;   // último terminado aquí: {date, day}
    private boolean discarding;    // `finishing` es sin guardar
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
        discarding = prefs.getBoolean("discarding", false);
        menu = parse(prefs.getString("menu", null));
        local = parse(prefs.getString("local", null));
        lastDone = parse(prefs.getString("lastDone", null));
    }

    private static JSONObject parse(String s) {
        if (s == null) return null;
        try { return new JSONObject(s); } catch (JSONException e) { return null; }
    }

    // ─── Suscripción ────────────────────────────────────────────────────

    void addListener(Listener l) { synchronized (listeners) { listeners.add(l); } }
    void removeListener(Listener l) { synchronized (listeners) { listeners.remove(l); } }

    static final int ORANGE = 0xFFFF4500;

    static final int CARD = 0xFF1E1E1E;

    // Colores elegidos en el móvil (src/domain/themes.js); naranja si no se saben.
    synchronized int accent() { return prefs.getInt("accent", ORANGE); }
    /** El de apoyo: lo que no es un botón. */
    synchronized int second() { return prefs.getInt("second", accent()); }
    synchronized int card() { return prefs.getInt("card", CARD); }
    /** Letra sobre el acento: negra con los colores de ahora, blanca con los de un móvil sin actualizar. */
    synchronized int onAccent() { return prefs.contains("second") ? 0xFF0A0A0A : 0xFFFFFFFF; }

    private void readColors(JSONObject m) {
        SharedPreferences.Editor e = prefs.edit().remove("second").remove("card");
        try {
            JSONObject c = m.getJSONObject("colors");
            int accent = color(c, "accent"), second = color(c, "second"), card = color(c, "card");
            e.putInt("accent", accent).putInt("second", second).putInt("card", card);
        } catch (JSONException | RuntimeException old) {
            int accent = ORANGE;
            try { accent = color(m, "accent"); } catch (RuntimeException ignored) {}
            e.putInt("accent", accent);
        }
        e.apply();
    }

    private static int color(JSONObject o, String name) {
        return 0xFF000000 | android.graphics.Color.parseColor(o.optString(name));
    }

    private void changed() {
        SharedPreferences.Editor e = prefs.edit();
        e.putString("snapshot", snapshot != null ? snapshot.toString() : null);
        e.putString("pending", pending.toString());
        e.putString("rest", rest != null ? rest.toString() : null);
        e.putString("finishing", finishing);
        e.putBoolean("discarding", discarding);
        e.putString("menu", menu != null ? menu.toString() : null);
        e.putString("local", local != null ? local.toString() : null);
        e.putString("lastDone", lastDone != null ? lastDone.toString() : null);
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
        if (snapshot != null && startedHere() && !local.optBoolean("adopted")) {
            // Empezado aquí y el móvil aún no lo sabe: lo que mande es de antes.
            if (snap == null || !local.optString("sid").equals(snap.optString("sid")) || snap.optLong("ack", 0) < local.optLong("id")) return;
            try { local.put("adopted", true); } catch (JSONException ignored) {}
        }
        // Terminado aquí: una copia de antes de terminar no lo vuelve a abrir.
        if (snap != null && local != null && local.has("endId") && local.optString("sid").equals(snap.optString("sid"))
            && snap.optLong("ack", 0) < local.optLong("endId")) return;
        if (snap == null) {
            if (snapshot == null) return;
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
        // Mismo texto que extraLabel() en src/domain/live.js.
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
    /** Termina el entreno. discard = sin guardar nada (el móvil también lo descarta). */
    synchronized void finishSession(boolean discard) {
        if (snapshot == null) return;
        boolean here = startedHere();
        int done = doneCount();
        long now = System.currentTimeMillis();
        String sid = snapshot.optString("sid");
        JSONObject a = new JSONObject();
        try {
            a.put("id", Math.max(now, lastId() + 1));
            a.put("sid", sid);
            // Tipo propio: una app del móvil sin actualizar no lo entiende, y mejor
            // que lo ignore a que guarde lo descartado.
            a.put("type", discard ? "discard" : "finish");
            a.put("at", now);
            if (here) a.put("watch", true);
            if (done > 0 && !discard) {
                // sid: "día-AAAA-MM-DD"
                int cut = sid.indexOf('-');
                lastDone = new JSONObject().put("day", Integer.parseInt(sid.substring(0, cut))).put("date", sid.substring(cut + 1)).put("id", a.optLong("id"));
            }
            // Empezado aquí: el móvil lo recibe todo aunque ahora no esté; no hay que esperarle.
            if (here) local.put("endId", a.optLong("id"));
        } catch (JSONException | NumberFormatException | IndexOutOfBoundsException ignored) {}
        if (here) {
            snapshot = null;
            pending = new JSONArray();
        } else {
            finishing = sid;
            discarding = discard;
        }
        rest = null;
        RestAlarm.cancel(ctx);
        PhoneLink.send(ctx, a);
        changed();
    }

    // ─── Menú: empezar desde el reloj ───────────────────────────────────

    synchronized void onMenu(JSONObject m) {
        if (m == null && menu == null) return;
        if (m != null && menu != null && m.optLong("ts") == menu.optLong("ts")) return;
        menu = m;
        if (m != null) readColors(m); // sin menú, se queda el último color
        // El móvil ya lo ha guardado (o lo tiene resuelto): desde aquí manda él. Si
        // luego se borra allí, tampoco cuenta aquí.
        if (m != null && lastDone != null && (!waitingPhone() || m.optLong("ack") >= lastDone.optLong("id"))) lastDone = null;
        changed();
    }

    /** La app del móvil es más antigua que la del reloj. */
    synchronized boolean phoneOutdated() {
        try {
            return menu != null && menu.optInt("app") < ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionCode;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    synchronized boolean isDiscarding() { return discarding; }

    synchronized boolean hasMenu() { return menu != null; }

    private boolean startedHere() {
        return snapshot != null && local != null && !local.has("endId") && local.optString("sid").equals(snapshot.optString("sid"));
    }

    /** Fecha de las sesiones: en UTC, como en la app del móvil. */
    static String today() {
        return java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString();
    }

    /** Últimos entrenos: los que sabe el móvil y el terminado aquí si aún no lo sabe. */
    private List<JSONObject> recent() {
        List<JSONObject> out = new ArrayList<>();
        JSONArray r = menu != null ? menu.optJSONArray("recent") : null;
        boolean known = lastDone == null;
        for (int i = 0; r != null && i < r.length(); i++) {
            JSONObject s = r.optJSONObject(i);
            if (s == null) continue;
            out.add(s);
            // Con uno más nuevo en el móvil, el de aquí ya no cuenta.
            if (!known) {
                int c = s.optString("date").compareTo(lastDone.optString("date"));
                known = c > 0 || (c == 0 && s.optInt("day", -1) == lastDone.optInt("day", -2));
            }
        }
        if (!known) out.add(0, lastDone);
        return out;
    }

    /** Días de la rutina que se pueden empezar, en orden desde el que toca (sin el ya hecho hoy). */
    synchronized List<JSONObject> menuDays() {
        List<JSONObject> out = new ArrayList<>();
        JSONArray days = menu != null ? menu.optJSONArray("days") : null;
        if (days == null) return out;
        List<JSONObject> recent = recent();
        int count = Math.max(1, menu.optInt("count", days.length()));
        int next = !recent.isEmpty() && recent.get(0) == lastDone ? (lastDone.optInt("day") + 1) % count : menu.optInt("next");
        String today = today();
        for (int k = 0; k < count; k++) {
            int want = (next + k) % count;
            boolean done = false;
            for (JSONObject s : recent) if (today.equals(s.optString("date")) && s.optInt("day", -1) == want) done = true;
            for (int i = 0; i < days.length() && !done; i++) {
                JSONObject d = days.optJSONObject(i);
                if (d != null && d.optInt("day", -1) == want) out.add(d);
            }
        }
        return out;
    }

    /** Nombre del entreno hecho hoy, o null. */
    synchronized String doneToday() {
        JSONArray days = menu != null ? menu.optJSONArray("days") : null;
        if (days == null) return null;
        for (JSONObject s : recent()) {
            if (!today().equals(s.optString("date"))) continue;
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.optJSONObject(i);
                if (d != null && d.optInt("day", -1) == s.optInt("day", -2)) return d.optString("name");
            }
        }
        return null;
    }

    /** El último se hizo aquí y la app del móvil aún no lo ha guardado. */
    synchronized boolean waitingPhone() {
        List<JSONObject> r = recent();
        return lastDone != null && !r.isEmpty() && r.get(0) == lastDone;
    }

    synchronized int weekGoal() { return menu != null ? Math.max(1, menu.optInt("goal", 4)) : 4; }

    /** Entrenos de esta semana (desde el lunes). */
    synchronized int weekDone() {
        String monday = java.time.LocalDate.now().with(java.time.DayOfWeek.MONDAY).toString();
        int n = 0;
        for (JSONObject s : recent()) if (s.optString("date").compareTo(monday) >= 0) n++;
        return n;
    }

    /**
     * "Empezar" en el reloj: el entreno sale de lo que el móvil dejó preparado y
     * se le avisa. Desde aquí es un entreno normal; si el móvil no está, las
     * series le llegan cuando vuelva a conectarse.
     */
    synchronized boolean startDay(JSONObject day) {
        JSONObject plan = day != null ? day.optJSONObject("plan") : null;
        if (snapshot != null || plan == null) return false;
        long now = System.currentTimeMillis();
        long id = Math.max(now, lastId() + 1);
        String date = today();
        String sid = day.optInt("day") + "-" + date;
        JSONObject a = new JSONObject();
        try {
            JSONObject snap = new JSONObject(plan.toString());
            snap.put("sid", sid);
            snap.put("ack", 0);
            snap.put("ts", now);
            a.put("id", id);
            a.put("sid", sid);
            a.put("type", "start");
            a.put("day", day.optInt("day"));
            a.put("date", date);
            a.put("at", now);
            a.put("session", day.optJSONObject("session"));
            local = new JSONObject().put("sid", sid).put("id", id);
            snapshot = snap;
        } catch (JSONException e) {
            return false;
        }
        pending = new JSONArray();
        rest = null;
        finishing = null;
        PhoneLink.send(ctx, a);
        changed();
        return true;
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
