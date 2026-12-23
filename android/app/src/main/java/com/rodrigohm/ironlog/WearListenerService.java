package com.rodrigohm.ironlog;

import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Recibe lo que se hace en el reloj aunque la app del móvil esté en segundo
 * plano o con la pantalla bloqueada:
 *  - serie hecha: se guarda en la cola (la web la apunta al volver) y se
 *    arranca el descanso aquí mismo, para que pite en los cascos;
 *  - −30 s / +30 s / saltar: se aplican al cronómetro;
 *  - música: siguiente canción;
 *  - terminar: se para el descanso y va a la cola (la web guarda el entreno).
 */
public class WearListenerService extends com.google.android.gms.wearable.WearableListenerService {

    @Override
    public void onDataChanged(DataEventBuffer events) {
        for (DataEvent ev : events) {
            if (ev.getType() != DataEvent.TYPE_CHANGED) continue;
            DataItem item = ev.getDataItem();
            String path = item.getUri() != null ? item.getUri().getPath() : null;
            if (path == null || !path.startsWith(WearBridgePlugin.ACTION)) continue;
            JSONObject a = parse(item.getData());
            // Ya leída: se borra para que no se acumulen.
            Wearable.getDataClient(this).deleteDataItems(item.getUri());
            if (a == null) continue;
            handle(a);
        }
    }

    private void handle(JSONObject a) {
        String type = a.optString("type");
        if ("set".equals(type)) {
            if (!WearBridgePlugin.enqueue(this, a)) return;
            long endAt = a.optLong("endAt", 0);
            if (a.optInt("rest", 0) > 0 && endAt > System.currentTimeMillis()) {
                JSONObject next = a.optJSONObject("next");
                String exercise = next != null ? next.optString("exercise") : "";
                String setText = next != null ? next.optString("setText") : "";
                String lastText = next != null ? next.optString("lastText") : "";
                Intent i = new Intent(this, RestTimerService.class);
                i.setAction(RestTimerService.ACTION_START);
                i.putExtra(RestTimerService.EXTRA_END_AT, endAt);
                i.putExtra(RestTimerService.EXTRA_TITLE, "Descanso");
                i.putExtra(RestTimerService.EXTRA_BODY, body(exercise, setText, lastText));
                i.putExtra(RestTimerService.EXTRA_OFFSETS, new long[] { -2000, -1000, 0 });
                i.putExtra(RestTimerService.EXTRA_EXERCISE, exercise);
                i.putExtra(RestTimerService.EXTRA_SET_TEXT, setText);
                i.putExtra(RestTimerService.EXTRA_LAST_TEXT, lastText);
                startTimer(i);
            } else {
                // Superserie: sin descanso.
                Intent i = new Intent(this, RestTimerService.class);
                i.setAction(RestTimerService.ACTION_CANCEL_SILENT);
                send(i);
            }
            WearBridgePlugin.emitAction();
        } else if ("warmup".equals(type)) {
            // Aproximación hecha: no toca el descanso.
            if (WearBridgePlugin.enqueue(this, a)) WearBridgePlugin.emitAction();
        } else if ("finish".equals(type)) {
            if (!WearBridgePlugin.enqueue(this, a)) return;
            Intent i = new Intent(this, RestTimerService.class);
            i.setAction(RestTimerService.ACTION_CANCEL_SILENT);
            send(i);
            WearBridgePlugin.emitAction();
        } else if ("music".equals(type)) {
            // Siguiente canción. Si llega tarde (el móvil estaba lejos), ya no se pasa.
            if (Math.abs(System.currentTimeMillis() - a.optLong("at", 0)) < 15_000) MusicListenerService.next(this);
        } else if ("rest".equals(type)) {
            String op = a.optString("op");
            String action = "add30".equals(op) ? RestTimerService.ACTION_ADD_30
                : "sub30".equals(op) ? RestTimerService.ACTION_SUB_30
                : "skip".equals(op) ? RestTimerService.ACTION_SKIP
                : null;
            if (action == null) return;
            Intent i = new Intent(this, RestTimerService.class);
            i.setAction(action);
            send(i);
        }
    }

    /**
     * Durante un entreno con reloj el servicio del cronómetro sigue en primer
     * plano entre descansos (ver RestTimerService.ACTION_SESSION), así que se
     * le puede mandar la orden aunque la app esté en segundo plano. Si Android
     * lo cerró, el reloj sigue llevando su propio descanso.
     */
    private void startTimer(Intent i) {
        try {
            startService(i);
        } catch (Exception e) {
            try { ContextCompat.startForegroundService(this, i); } catch (Exception ignored) {}
        }
    }

    private void send(Intent i) {
        if (!RestTimerService.running) return;
        try { startService(i); } catch (Exception ignored) {}
    }

    private static String body(String exercise, String setText, String lastText) {
        StringBuilder b = new StringBuilder();
        if (!exercise.isEmpty()) b.append("Siguiente: ").append(exercise);
        if (!setText.isEmpty()) b.append(b.length() > 0 ? " · " : "").append(setText.toLowerCase());
        if (!lastText.isEmpty()) b.append(b.length() > 0 ? " · " : "").append(lastText.replace("Última vez:", "la última vez"));
        return b.toString();
    }

    private static JSONObject parse(byte[] data) {
        if (data == null) return null;
        try {
            return new JSONObject(new String(data, StandardCharsets.UTF_8));
        } catch (JSONException e) {
            return null;
        }
    }
}
