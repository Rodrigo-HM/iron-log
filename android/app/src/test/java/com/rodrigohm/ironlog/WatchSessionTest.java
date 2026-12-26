package com.rodrigohm.ironlog;

import static org.junit.Assert.*;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowApplication;
import org.robolectric.shadows.ShadowNotificationManager;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

/** El aviso "Entreno en curso" se va al salir desde el reloj, sin abrir el móvil. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class WatchSessionTest {

    private final Context c = RuntimeEnvironment.getApplication();
    private RestTimerService timer;
    private long id = 0;

    @Before
    public void arranca() { timer = Robolectric.buildService(RestTimerService.class).create().get(); }

    @After
    public void cierra() {
        app(false);
        RestTimerService.running = false;
        ReflectionHelpers.setStaticField(RestTimerService.class, "watchSession", false);
    }

    private void app(boolean open) {
        ReflectionHelpers.setStaticField(WearBridgePlugin.class, "instance", open ? new WearBridgePlugin() : null);
    }

    /** Lo que llega del reloj. */
    private void watch(String type, String extra) throws Exception {
        long now = System.currentTimeMillis();
        JSONObject a = new JSONObject("{\"type\":\"" + type + "\",\"sid\":\"0-2026-06-10\"" + extra + "}").put("id", now + ++id).put("at", now);
        WearListenerService s = Robolectric.buildService(WearListenerService.class).get();
        ReflectionHelpers.callInstanceMethod(s, "handle", ClassParameter.from(JSONObject.class, a));
    }

    /** Android entrega al cronómetro lo que se le haya mandado, en orden. */
    private void deliver() {
        ShadowApplication phone = Shadow.extract(c);
        for (Intent i; (i = phone.getNextStartedService()) != null; ) timer.onStartCommand(i, 0, 1);
    }

    private int notices() {
        return ((ShadowNotificationManager) Shadow.extract(c.getSystemService(NotificationManager.class))).size();
    }

    private void salir(boolean open, String how) throws Exception {
        app(open);
        watch("start", ",\"day\":0");
        deliver();
        assertEquals(1, notices());
        watch(how, ",\"watch\":true");
        deliver();
        assertEquals(0, notices());
        assertFalse(RestTimerService.running);
    }

    @Test public void salirConLaAppCerrada() throws Exception { salir(false, "discard"); }

    @Test public void salirConLaAppEnSegundoPlano() throws Exception { salir(true, "discard"); }

    @Test public void terminarConLaAppEnSegundoPlano() throws Exception { salir(true, "finish"); }

    @Test
    public void salirMuyRapido() throws Exception {
        watch("start", ",\"day\":0");
        watch("set", ",\"rest\":90,\"endAt\":" + (System.currentTimeMillis() + 90_000));
        watch("discard", ",\"watch\":true"); // llega antes de que arranque el cronómetro
        deliver();
        assertEquals(0, notices());
        assertFalse(RestTimerService.running);
    }

    /** La app, al abrirse sin entreno, también lo limpia (WearBridge.clear). */
    @Test
    public void limpiarDesdeLaApp() throws Exception {
        watch("start", ",\"day\":0");
        deliver();
        WearBridgePlugin.endSession(c);
        deliver();
        assertEquals(0, notices());
    }

    /** Empezado en el móvil: lo cierra el móvil; mientras, el aviso sigue. */
    @Test
    public void empezadoEnElMovil() throws Exception {
        app(true);
        watch("start", ",\"day\":0");
        watch("finish", "");
        deliver();
        assertEquals(1, notices());
    }
}
