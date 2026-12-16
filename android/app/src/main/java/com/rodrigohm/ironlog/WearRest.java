package com.rodrigohm.ironlog;

import android.content.Context;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/** Descanso del móvil → reloj (ruta /ironlog/rest de la capa de datos). */
final class WearRest {

    private WearRest() {}

    static void publish(Context ctx, long endAt, long totalMs, String reason, String exercise, String setText, String lastText) {
        JSONObject j = new JSONObject();
        try {
            j.put("endAt", endAt);
            j.put("total", totalMs);
            j.put("ts", System.currentTimeMillis());
            j.put("reason", reason);
            j.put("exercise", exercise);
            j.put("setText", setText);
            j.put("lastText", lastText);
        } catch (JSONException ignored) {}
        try {
            PutDataRequest req = PutDataRequest.create(WearBridgePlugin.REST);
            req.setData(j.toString().getBytes(StandardCharsets.UTF_8));
            req.setUrgent();
            Wearable.getDataClient(ctx).putDataItem(req);
        } catch (Exception ignored) {
            // Sin Google Play Services: no hay reloj al que avisar.
        }
    }
}
