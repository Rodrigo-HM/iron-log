package com.rodrigohm.ironlog.shared;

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
        int extra = rest > 0 ? extraRest(step, reps, effort) : 0;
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
            String why = extra > 0 ? "+" + extra + " s: al límite · " : "";
            a.put("next", new JSONObject()
                .put("exercise", next.optString("name"))
                .put("setText", why + next.optString("setText"))
                .put("lastText", nextText));
        }
        return a;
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
}
