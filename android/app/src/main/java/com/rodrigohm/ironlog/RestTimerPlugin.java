package com.rodrigohm.ironlog;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Puente entre la web (src/adapters/restTimer.js) y RestTimerService.
 * Eventos hacia la web: "finished", "changed" {endAt} y "cancelled".
 */
@CapacitorPlugin(
    name = "RestTimer",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class RestTimerPlugin extends Plugin {

    private static RestTimerPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    static void emit(String event, Long endAt) {
        RestTimerPlugin p = instance;
        if (p == null) return;
        JSObject data = new JSObject();
        if (endAt != null) data.put("endAt", endAt);
        p.notifyListeners(event, data, true);
    }

    @PluginMethod
    public void start(PluginCall call) {
        // Date.now() llega como entero largo (Long): getDouble() de Capacitor
        // devuelve null con Long, así que se lee como Number.
        Object endAtRaw = call.getData().opt("endAt");
        if (!(endAtRaw instanceof Number)) {
            call.reject("endAt requerido");
            return;
        }
        long endAt = ((Number) endAtRaw).longValue();
        long[] offsets = new long[] { -2000, -1000, 0 };
        JSArray arr = call.getArray("beepOffsetsMs");
        if (arr != null) {
            try {
                offsets = new long[arr.length()];
                for (int i = 0; i < arr.length(); i++) offsets[i] = arr.getLong(i);
            } catch (Exception ignored) {
                offsets = new long[] { -2000, -1000, 0 };
            }
        }
        Intent intent = new Intent(getContext(), RestTimerService.class);
        intent.setAction(RestTimerService.ACTION_START);
        intent.putExtra(RestTimerService.EXTRA_END_AT, endAt);
        intent.putExtra(RestTimerService.EXTRA_TITLE, call.getString("title", "Descanso"));
        intent.putExtra(RestTimerService.EXTRA_BODY, call.getString("body", ""));
        intent.putExtra(RestTimerService.EXTRA_OFFSETS, offsets);
        intent.putExtra(RestTimerService.EXTRA_EXERCISE, call.getString("exercise", ""));
        intent.putExtra(RestTimerService.EXTRA_SET_TEXT, call.getString("setText", ""));
        intent.putExtra(RestTimerService.EXTRA_LAST_TEXT, call.getString("lastText", ""));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo arrancar el cronómetro: " + e.getMessage());
        }
    }

    /**
     * Prueba de sonido: un descanso de 2,3 s con sus tres pitidos. Devuelve el
     * volumen multimedia (0 = silenciado) para avisar en la app.
     */
    @PluginMethod
    public void testBeep(PluginCall call) {
        Intent intent = new Intent(getContext(), RestTimerService.class);
        intent.setAction(RestTimerService.ACTION_START);
        intent.putExtra(RestTimerService.EXTRA_END_AT, System.currentTimeMillis() + 2300);
        intent.putExtra(RestTimerService.EXTRA_TITLE, "Prueba de sonido");
        intent.putExtra(RestTimerService.EXTRA_BODY, "");
        intent.putExtra(RestTimerService.EXTRA_OFFSETS, new long[] { -2000, -1000, 0 });
        JSObject res = new JSObject();
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {
            res.put("musicVolume", am.getStreamVolume(AudioManager.STREAM_MUSIC));
            res.put("musicVolumeMax", am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        }
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("No se pudo arrancar el cronómetro: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setColor(PluginCall call) {
        RestTimerService.setAccent(getContext(), call.getString("color", ""));
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Intent intent = new Intent(getContext(), RestTimerService.class);
        intent.setAction(RestTimerService.ACTION_CANCEL_SILENT);
        try {
            getContext().startService(intent);
        } catch (Exception ignored) {
            // Si el servicio no está en marcha no hay nada que cancelar.
        }
        call.resolve();
    }

    /**
     * Entreno con reloj: con active=true el servicio se queda en primer plano
     * entre descansos (se llama con la app delante, al empezar o retomar el
     * entreno); con active=false vuelve al comportamiento normal.
     */
    @PluginMethod
    public void session(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        Intent intent = new Intent(getContext(), RestTimerService.class);
        intent.setAction(RestTimerService.ACTION_SESSION);
        intent.putExtra(RestTimerService.EXTRA_ACTIVE, active);
        try {
            if (active) ContextCompat.startForegroundService(getContext(), intent);
            else if (RestTimerService.running) getContext().startService(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo preparar el cronómetro: " + e.getMessage());
        }
    }

    @Override
    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("notifications", "granted");
            call.resolve(res);
            return;
        }
        super.requestPermissions(call);
    }
}
