package com.rodrigohm.ironlog.shared;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Una serie hecha fuera de la app: en el reloj o en la notificación del móvil.
 * Las dos hacen la misma acción, que recoge src/domain/watchBrain.js. Los pasos
 * (`step`, `next`) son los de buildWatchSnapshot (src/domain/watchSteps.js).
 */
public final class SetAction {

    private SetAction() {}

    /** nextText: lo que se enseña de la siguiente durante el descanso. */
    public static JSONObject of(long id, String sid, JSONObject step, String kg, String reps, String effort,
                                JSONObject next, String nextText, long now) throws JSONException {
        int rest = step.optInt("rest", 0);
        int extra = rest > 0 && "fail".equals(effort) ? step.optInt("failRest", 0) : 0; // lo manda el móvil
        rest += extra;
        JSONObject a = new JSONObject();
        a.put("id", id);
        a.put("sid", sid);
        a.put("type", "set");
        a.put("ex", step.optInt("ex"));
        a.put("set", step.optInt("set"));
        a.put("kg", kg);
        a.put("reps", reps);
        if (effort != null) a.put("effort", effort);
        a.put("at", now);
        a.put("rest", rest);
        if (extra > 0) a.put("extra", extra);
        a.put("endAt", rest > 0 ? now + rest * 1000L : 0);
        if (next != null) {
            // Mismo texto que extraLabel() en src/domain/live.js.
            String why = extra > 0 ? "+" + extra + " s: fallo · " : "";
            a.put("next", new JSONObject()
                .put("exercise", next.optString("name"))
                .put("setText", why + next.optString("setText"))
                .put("lastText", nextText));
        }
        return a;
    }

    /** ¿Es el esfuerzo que toca en esa serie? Un paso sin "aim" (descarga, app sin actualizar) no marca ninguno. */
    public static boolean isAim(JSONObject step, String effort) {
        JSONArray aim = step.optJSONArray("aim");
        for (int i = 0; aim != null && i < aim.length(); i++) if (effort.equals(aim.optString(i))) return true;
        return false;
    }
}
