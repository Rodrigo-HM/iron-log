package com.rodrigohm.ironlog;

import static org.junit.Assert.*;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowApplication;
import org.robolectric.shadows.ShadowNotificationManager;
import org.robolectric.shadows.ShadowSystemClock;
import org.robolectric.util.ReflectionHelpers;

/** Apuntar la serie que toca desde la notificación del entreno, con un toque. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class, qualifiers = "w393dp-h800dp-night-xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class NextSetTest {

    private static final String SID = "0-2026-06-10";
    private final Context c = RuntimeEnvironment.getApplication();
    private RestTimerService timer;

    @Before
    public void empieza() {
        ReflectionHelpers.setStaticField(WearBridgePlugin.class, "instance", new WearBridgePlugin()); // la app, abierta
        timer = Robolectric.buildService(RestTimerService.class).create().get();
        RestTimerService.session(c, true);
        deliver();
    }

    @After
    public void acaba() {
        ReflectionHelpers.setStaticField(WearBridgePlugin.class, "instance", null);
        ReflectionHelpers.setStaticField(RestTimerService.class, "watchSession", false);
        RestTimerService.running = false;
        NextSet.show(null);
    }

    // ─── Ayudas ─────────────────────────────────────────────────────────

    private static JSONObject step(int ex, int set, String name, String kg, String reps, int rest) throws Exception {
        return new JSONObject().put("ex", ex).put("set", set).put("name", name).put("setText", "Serie " + (set + 1) + " de 4")
            .put("kg", kg).put("reps", reps).put("effort", true).put("rest", rest)
            .put("info", "Objetivo: " + kg + " kg × " + reps);
    }

    /** Lo que manda la app: las series que faltan. */
    private void left(JSONObject... steps) throws Exception {
        NextSet.show(new JSONObject().put("sid", SID).put("ts", System.currentTimeMillis()).put("steps", new JSONArray(steps)).toString());
        RestTimerService.refresh(c);
        deliver();
    }

    /** Android entrega al cronómetro lo que se le haya mandado, en orden. */
    private void deliver() {
        ShadowApplication phone = Shadow.extract(c);
        for (Intent i; (i = phone.getNextStartedService()) != null; ) timer.onStartCommand(i, 0, 1);
    }

    private Notification notice() {
        ShadowNotificationManager nm = Shadow.extract(c.getSystemService(NotificationManager.class));
        assertEquals(1, nm.size());
        return nm.getAllNotifications().get(0);
    }

    private View open() { return notice().bigContentView.apply(c, new FrameLayout(c)); }

    private String text(int id) { return ((TextView) open().findViewById(id)).getText().toString(); }

    private boolean shown(int id) {
        for (View v = open().findViewById(id); ; v = (View) v.getParent()) {
            if (v == null || v.getVisibility() != View.VISIBLE) return false;
            if (!(v.getParent() instanceof View)) return true;
        }
    }

    private void tap(int id) {
        assertTrue(open().findViewById(id).performClick());
        deliver();
    }

    private void wait(int seconds) { ShadowSystemClock.advanceBy(java.time.Duration.ofSeconds(seconds)); }

    private JSONObject last() {
        JSONArray q = WearBridgePlugin.queue(c);
        return q.optJSONObject(q.length() - 1);
    }

    private int queued() { return WearBridgePlugin.queue(c).length(); }

    /** Recién empezado, la app aún no ha dicho qué toca. */
    @Test
    public void antesDeSaberQueToca() {
        assertEquals("Entreno en curso", notice().extras.getString(Notification.EXTRA_TITLE));
        assertNull(notice().extras.getString(Notification.EXTRA_TEXT));
    }

    // ─── Pruebas ────────────────────────────────────────────────────────

    @Test
    public void ensenaLaSerieQueToca() throws Exception {
        left(step(1, 1, "Sentadilla hack", "82.5", "10", 180), step(1, 2, "Sentadilla hack", "82.5", "9", 180));
        assertEquals("Sentadilla hack", text(R.id.notif_exercise));
        assertEquals("Serie 2 de 4", text(R.id.notif_set));
        assertEquals("82,5 kg × 10", text(R.id.notif_goal));
        assertFalse("el objetivo ya está en grande", shown(R.id.notif_last));
        assertFalse(shown(R.id.notif_done));
    }

    @Test
    public void unToqueLaApuntaYEmpiezaElDescanso() throws Exception {
        left(step(1, 1, "Sentadilla hack", "82.5", "10", 180), step(1, 2, "Sentadilla hack", "82.5", "9", 180));
        long now = System.currentTimeMillis();
        tap(R.id.notif_hard);
        assertEquals(1, queued());
        JSONObject a = last();
        assertEquals("set", a.optString("type"));
        assertEquals(SID, a.optString("sid"));
        assertEquals(1, a.optInt("ex"));
        assertEquals(1, a.optInt("set"));
        assertEquals("82.5", a.optString("kg"));
        assertEquals("10", a.optString("reps"));
        assertEquals("hard", a.optString("effort"));
        assertEquals(180, a.optInt("rest"));
        assertEquals(now + 180_000, a.optLong("endAt"), 2000);
        assertTrue("cuenta atrás", shown(R.id.notif_chrono));
        assertEquals("Serie 3 de 4", text(R.id.notif_set));
        assertEquals("Objetivo: 82.5 kg × 9", text(R.id.notif_last));
    }

    @Test
    public void unaRepMasOMenos() throws Exception {
        left(step(0, 0, "Remo", "60", "10", 120), step(0, 1, "Remo", "60", "10", 120));
        tap(R.id.notif_less);
        tap(R.id.notif_less);
        assertEquals("60 kg × 8", text(R.id.notif_goal));
        tap(R.id.notif_more);
        assertEquals("60 kg × 9", text(R.id.notif_goal));
        tap(R.id.notif_good);
        assertEquals("9", last().optString("reps"));
        // La siguiente vuelve a lo que le toca.
        tapSkip();
        assertEquals("60 kg × 10", text(R.id.notif_goal));
        assertEquals("Serie 2 de 4", text(R.id.notif_set));
    }

    private void tapSkip() {
        timer.onStartCommand(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_SKIP), 0, 1);
        deliver();
    }

    @Test
    public void dosToquesSeguidosSonUno() throws Exception {
        // Superserie: sin descanso, la siguiente sale al momento bajo el mismo dedo.
        left(step(0, 0, "Curl", "20", "10", 0), step(1, 0, "Gemelo", "70", "12", 90), step(0, 1, "Curl", "20", "10", 0));
        View before = open();
        before.findViewById(R.id.notif_good).performClick();
        before.findViewById(R.id.notif_good).performClick();
        deliver();
        assertEquals(1, queued());
        assertEquals("Gemelo", text(R.id.notif_exercise));
        tap(R.id.notif_good);
        assertEquals("demasiado seguido", 1, queued());
        wait(3);
        tap(R.id.notif_good);
        assertEquals(2, queued());
        assertEquals(1, last().optInt("ex"));
    }

    @Test
    public void marcaElEsfuerzoQueToca() throws Exception {
        left(step(0, 0, "Remo", "60", "10", 120).put("aim", new JSONArray().put("good").put("hard")));
        View v = open();
        assertEquals("Justo, es lo que toca", String.valueOf(v.findViewById(R.id.notif_hard).getContentDescription()));
        assertEquals("Regular, es lo que toca", String.valueOf(v.findViewById(R.id.notif_good).getContentDescription()));
        assertNull(v.findViewById(R.id.notif_easy).getContentDescription());
        assertNull(v.findViewById(R.id.notif_fail).getContentDescription());
    }

    @Test
    public void fallarSumaDescanso() throws Exception {
        JSONObject s = step(0, 0, "Remo", "60", "10", 120).put("failRest", 30);
        left(s, step(0, 1, "Remo", "60", "10", 120));
        tap(R.id.notif_fail);
        assertEquals(150, last().optInt("rest"));
        assertEquals(30, last().optInt("extra"));
        assertEquals("+30 s: fallo · Serie 2 de 4", text(R.id.notif_set));
    }

    @Test
    public void descansandoNoSePuedeApuntar() throws Exception {
        left(step(0, 0, "Remo", "60", "10", 120), step(0, 1, "Remo", "60", "10", 120), step(0, 2, "Remo", "60", "10", 120));
        View before = open();
        tap(R.id.notif_good);
        assertNull(open().findViewById(R.id.notif_good));
        wait(5);
        before.findViewById(R.id.notif_good).performClick(); // un toque que llega tarde
        deliver();
        assertEquals(1, queued());
    }

    /** La app recoge la serie y aún no ha mandado lo que queda: no se vuelve a enseñar la hecha. */
    @Test
    public void laHechaNoVuelve() throws Exception {
        left(step(0, 0, "Remo", "60", "10", 120), step(0, 1, "Remo", "60", "9", 120));
        tap(R.id.notif_good);
        c.getSharedPreferences("ironlog_wear", Context.MODE_PRIVATE).edit().putString("queue", "[]").apply();
        tapSkip();
        assertEquals("Serie 2 de 4", text(R.id.notif_set));
        // Con el peso cambiado por el aviso en directo.
        wait(1);
        left(step(0, 1, "Remo", "55", "9", 120).put("info", "Baja a 55 kg"));
        assertEquals("55 kg × 9", text(R.id.notif_goal));
        assertEquals("Baja a 55 kg", text(R.id.notif_last));
    }

    @Test
    public void alAcabarElDescansoSaleLaSiguiente() throws Exception {
        left(step(0, 0, "Remo", "60", "10", 120), step(0, 1, "Remo", "60", "9", 120));
        tap(R.id.notif_good);
        org.robolectric.shadows.ShadowLooper.idleMainLooper(130, java.util.concurrent.TimeUnit.SECONDS);
        assertEquals("60 kg × 9", text(R.id.notif_goal));
        assertTrue((notice().flags & Notification.FLAG_ONGOING_EVENT) != 0);
    }

    @Test
    public void laUltimaNoEmpiezaDescanso() throws Exception {
        left(step(0, 3, "Remo", "60", "10", 120));
        tap(R.id.notif_easy);
        assertEquals(1, queued());
        assertEquals("No quedan series: ábrela para guardar", notice().extras.getString(Notification.EXTRA_TEXT));
    }

    @Test
    public void sinPesoHayQueAbrirLaApp() throws Exception {
        left(step(0, 0, "Press", "", "", 120).put("info", ""));
        assertEquals("Pon el peso en la app", text(R.id.notif_last));
        assertFalse(shown(R.id.notif_good));
        assertFalse(shown(R.id.notif_goal));
    }

    @Test
    public void sinEsfuerzoSoloHecha() throws Exception {
        left(step(0, 1, "Remo", "50", "12", 90).put("effort", false), step(0, 2, "Remo", "50", "12", 90));
        assertFalse(shown(R.id.notif_good));
        tap(R.id.notif_done);
        assertFalse(last().has("effort"));
        assertEquals("12", last().optString("reps"));
    }

    @Test
    public void laAproximacionSeRecuerda() throws Exception {
        left(step(0, 0, "Remo", "60", "10", 120).put("warmupText", "Aproxima: 30×8 · 45×4"));
        assertEquals("Aproxima: 30×8 · 45×4", text(R.id.notif_last));
    }

    /** Marcada en el reloj: la notificación pasa a la siguiente. */
    @Test
    public void marcadaEnElReloj() throws Exception {
        left(step(0, 0, "Curl", "20", "10", 0), step(1, 0, "Gemelo", "70", "12", 90));
        WearListenerService.setDone(c, new JSONObject().put("id", 7).put("type", "set").put("sid", SID).put("ex", 0).put("set", 0).put("rest", 0));
        deliver();
        assertEquals("Gemelo", text(R.id.notif_exercise));
    }

    /** Terminado: la notificación se va y no queda nada que apuntar. */
    @Test
    public void alTerminarSeVa() throws Exception {
        left(step(0, 0, "Curl", "20", "10", 60));
        WearBridgePlugin.endSession(c);
        deliver();
        assertEquals(0, ((ShadowNotificationManager) Shadow.extract(c.getSystemService(NotificationManager.class))).size());
        assertNull(NextSet.step(c));
    }

    /** Capturas en app/build/capturas, para verla sin móvil. */
    @Test
    public void capturas() throws Exception {
        left(step(1, 1, "Sentadilla hack", "82.5", "10", 180).put("aim", new JSONArray().put("good").put("hard")), step(1, 2, "Sentadilla hack", "82.5", "9", 180));
        shot("toca", false);
        shot("toca-plegada", true);
        left(step(1, 1, "Elevaciones laterales en polea", "82.5", "10", 180).put("info", "Fallaste: hoy, 1 rep menos en las que quedan"));
        shot("toca-aviso", false);
        RuntimeEnvironment.setFontScale(1.3f);
        shot("toca-letra-grande", false);
        shot("toca-plegada-letra-grande", true);
    }

    private void shot(String name, boolean folded) throws Exception {
        float d = c.getResources().getDisplayMetrics().density;
        Notification n = notice();
        View v = (folded ? n.contentView : n.bigContentView).apply(c, new FrameLayout(c));
        int w = (int) (310 * d);
        v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
        v.layout(0, 0, w, v.getMeasuredHeight());
        System.out.println(name + ": " + Math.round(v.getMeasuredHeight() / d) + " dp de alto");
        assertTrue(name + " no cabe", v.getMeasuredHeight() / d <= (folded ? 64 : 256 - 48));
        Bitmap b = Bitmap.createBitmap(w, v.getMeasuredHeight(), Bitmap.Config.ARGB_8888);
        b.eraseColor(0xFF2B2B2F);
        v.draw(new Canvas(b));
        File dir = new File("build/capturas");
        dir.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
    }
}
