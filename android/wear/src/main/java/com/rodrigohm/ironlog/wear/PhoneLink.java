package com.rodrigohm.ironlog.wear;

import android.content.Context;
import android.net.Uri;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.DataItemBuffer;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Conexión con el móvil por la capa de datos de Wear OS (Bluetooth, sin
 * internet). Rutas:
 *   /ironlog/session        móvil → reloj: series que faltan (JSON)
 *   /ironlog/rest           móvil → reloj: descanso en curso (JSON)
 *   /ironlog/menu           móvil → reloj: los días de la rutina, listos para empezar (JSON)
 *   /ironlog/music          móvil → reloj: canción que suena (JSON y carátula)
 *   /ironlog/action/{id}    reloj → móvil: entreno empezado, serie hecha o cambio del descanso
 * Las acciones van como datos (no como mensajes) para que, si el móvil no
 * está a mano en ese momento, lleguen en cuanto vuelva a conectarse.
 */
final class PhoneLink {

    static final String SESSION = "/ironlog/session";
    static final String REST = "/ironlog/rest";
    static final String MENU = "/ironlog/menu";
    static final String MUSIC = "/ironlog/music";
    static final String ACTION = "/ironlog/action/";

    /** ¿Está el móvil conectado? null = aún no se sabe. Solo en el hilo principal. */
    static Boolean connected = null;

    private PhoneLink() {}

    /** Pregunta si el móvil está conectado y avisa solo si ha cambiado. */
    static void checkPhone(Context ctx, Runnable onChange) {
        try {
            Wearable.getNodeClient(ctx).getConnectedNodes()
                .addOnSuccessListener(nodes -> setConnected(!nodes.isEmpty(), onChange))
                .addOnFailureListener(e -> setConnected(false, onChange));
        } catch (Exception ignored) {
            // Sin Google Play Services.
        }
    }

    private static void setConnected(boolean on, Runnable onChange) {
        if (connected != null && connected == on) return;
        connected = on;
        onChange.run();
    }

    static void send(Context ctx, JSONObject action) {
        try {
            sendItem(ctx, action);
        } catch (Exception ignored) {
            // Sin Google Play Services: nada que hacer.
        }
    }

    private static void sendItem(Context ctx, JSONObject action) {
        PutDataRequest req = PutDataRequest.create(ACTION + action.optLong("id"));
        req.setData(action.toString().getBytes(StandardCharsets.UTF_8));
        req.setUrgent();
        Wearable.getDataClient(ctx).putDataItem(req);
    }

    static JSONObject json(DataItem item) {
        byte[] data = item.getData();
        if (data == null) return null;
        try {
            return new JSONObject(new String(data, StandardCharsets.UTF_8));
        } catch (JSONException e) {
            return null;
        }
    }

    /** Lee lo último que dejó el móvil (al abrir la app). */
    static void refresh(Context ctx) {
        try {
            read(ctx);
        } catch (Exception ignored) {
            // Sin Google Play Services: se queda con lo guardado.
        }
        Music.refresh(ctx);
    }

    private static void read(Context ctx) {
        Store store = Store.get(ctx);
        Wearable.getDataClient(ctx)
            .getDataItems(new Uri.Builder().scheme("wear").path(SESSION).build())
            .addOnSuccessListener(buf -> {
                JSONObject snap = newest(buf, SESSION);
                buf.release();
                store.onSnapshot(snap);
            });
        Wearable.getDataClient(ctx)
            .getDataItems(new Uri.Builder().scheme("wear").path(MENU).build())
            .addOnSuccessListener(buf -> {
                JSONObject menu = newest(buf, MENU);
                buf.release();
                store.onMenu(menu);
            });
        Wearable.getDataClient(ctx)
            .getDataItems(new Uri.Builder().scheme("wear").path(REST).build())
            .addOnSuccessListener(buf -> {
                JSONObject r = newest(buf, REST);
                buf.release();
                if (r != null) store.onPhoneRest(r);
            });
    }

    /** Si hay varios nodos (no debería), se queda con el más reciente. */
    private static JSONObject newest(DataItemBuffer buf, String path) {
        JSONObject best = null;
        for (DataItem item : buf) {
            if (item.getUri() == null || !path.equals(item.getUri().getPath())) continue;
            JSONObject j = json(item);
            if (j == null) continue;
            if (best == null || j.optLong("ts", 0) > best.optLong("ts", 0)) best = j;
        }
        return best;
    }
}
