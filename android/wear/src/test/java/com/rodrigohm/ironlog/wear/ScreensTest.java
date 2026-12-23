package com.rodrigohm.ironlog.wear;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadows.ShadowLooper;

/** Pinta las pantallas del reloj en PNG (build/capturas) para revisarlas. */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 34, qualifiers = "w225dp-h225dp-round-watch-xhdpi")
public class ScreensTest {

    private static JSONObject step(int ex, int set, String name, String label, String setText, String kg, String reps, double kgStep, boolean effort, int rest, String info) throws Exception {
        return new JSONObject().put("ex", ex).put("set", set).put("name", name).put("label", label).put("setText", setText)
            .put("kg", kg).put("reps", reps).put("kgStep", kgStep).put("effort", effort).put("rest", rest).put("info", info);
    }

    private static JSONObject snapshot() throws Exception {
        JSONArray steps = new JSONArray()
            .put(step(0, 0, "Press banca plano con barra", "TOP", "Serie 1 de 3", "100", "8", 2.5, true, 240, "Objetivo: 100 kg × 8"))
            .put(step(0, 1, "Press banca plano con barra", "B1", "Serie 2 de 3", "90", "9", 2.5, false, 180, "Objetivo: 90 kg × 9"))
            .put(step(1, 0, "Elevaciones laterales en polea", "1", "Serie 1 de 3", "7.5", "15", 1, false, 90, "Última vez: 7,5 kg × 14"));
        return new JSONObject().put("v", 1).put("sid", "0-2026-12-16").put("title", "Torso A").put("ack", 0)
            .put("done", 4).put("total", 22).put("steps", steps);
    }

    private String prefix = "";

    private void shot(ActivityController<MainActivity> c, String name) throws Exception {
        ShadowLooper.idleMainLooper();
        View root = c.get().getWindow().getDecorView();
        int w = root.getWidth(), h = root.getHeight();
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        root.draw(new Canvas(bmp));
        // Máscara redonda, como la pantalla del reloj.
        android.graphics.Paint clear = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        clear.setColor(0xFF444444);
        Canvas cv = new Canvas(bmp);
        android.graphics.Path outside = new android.graphics.Path();
        outside.setFillType(android.graphics.Path.FillType.INVERSE_WINDING);
        outside.addCircle(w / 2f, h / 2f, Math.min(w, h) / 2f, android.graphics.Path.Direction.CW);
        cv.drawPath(outside, clear);
        File dir = new File("build/capturas");
        dir.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(dir, prefix + name + ".png"))) {
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    @Test
    public void screens() throws Exception {
        prefix = "";
        all();
    }

    /** Galaxy Watch pequeño (40 mm) y letra del sistema grande. */
    @Test
    @Config(sdk = 34, qualifiers = "w192dp-h192dp-round-watch-xhdpi")
    public void small() throws Exception {
        prefix = "p-";
        org.robolectric.RuntimeEnvironment.setFontScale(1.3f);
        all();
    }

    private void all() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        shot(c, "1-sin-entreno");

        store.onSnapshot(snapshot());
        shot(c, "2-serie");

        findByText(c.get().getWindow().getDecorView(), "100 kg × 8").performClick();
        shot(c, "2b-cambiar");
        findByText(c.get().getWindow().getDecorView(), "+").performClick();
        findByText(c.get().getWindow().getDecorView(), "OK").performClick();
        shot(c, "2c-cambiado");
        // "Hecha" en un básico → pregunta el esfuerzo.
        View done = findByText(c.get().getWindow().getDecorView(), "✓  Hecha");
        done.performClick();
        shot(c, "3-esfuerzo");

        View hard = findByText(c.get().getWindow().getDecorView(), "Justo");
        hard.performClick();
        ShadowLooper.idleMainLooper();
        shot(c, "4-descanso");

        store.restAction("skip");
        shot(c, "5-siguiente");
        findByText(c.get().getWindow().getDecorView(), "Terminar entreno").performClick();
        shot(c, "5a-terminar-a-medias");
        findByText(c.get().getWindow().getDecorView(), "← Seguir entrenando").performClick();
        ShadowLooper.idleMainLooper();
        if (findByText(c.get().getWindow().getDecorView(), "Terminar entreno") == null) throw new AssertionError("no vuelve a la serie");
        JSONObject sn = snapshot();
        sn.put("steps", new JSONArray().put(step(3, 1, "Extensión de cuádriceps en máquina", "2", "Serie 2 de 4", "", "", 5, false, 90, "")));
        store.onSnapshot(sn);
        shot(c, "5b-sin-peso");

        JSONObject last = snapshot();
        last.put("steps", new JSONArray());
        store.onSnapshot(last);
        shot(c, "6-fin");
        findByText(c.get().getWindow().getDecorView(), "Terminar").performClick();
        shot(c, "6b-guardando");
        if (!store.isFinishing()) throw new AssertionError("no queda en guardando");
        // Una nueva copia de la sesión (el móvil aún no ha guardado) no lo cambia.
        store.onSnapshot(last);
        if (!store.isFinishing()) throw new AssertionError("se pierde el guardando");
        // El móvil guarda y borra la sesión: el reloj vuelve a "sin entreno".
        store.onSnapshot(null);
        shot(c, "6c-guardado");
        if (store.isFinishing()) throw new AssertionError("sigue en guardando");
    }

    /** Al límite: el reloj suma los segundos él solo y dice por qué, sin esperar al móvil. */
    @Test
    public void limitAddsRest() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        Store store = Store.get(c.get());
        // kg, reps, esfuerzo, segundos de descanso esperados (150 de base)
        Object[][] cases = {
            { "50", "9", "limit", 180 }, { "50.0", "12", "limit", 180 },
            { "50", "6", "limit", 180 },   // aunque toque bajar el peso
            { "50", "9", "hard", 150 },
            { "52.5", "9", "limit", 180 }, // o lleve otro peso
        };
        int n = 0;
        for (Object[] k : cases) {
            store.onSnapshot(null);
            JSONObject first = step(0, 0, "Press inclinado en multipower", "1", "Serie 1 de 4", "50", "10", 2.5, true, 150, "Objetivo: 50 kg × 10")
                .put("limitRest", new JSONObject().put("sec", 30).put("kg", "50").put("minReps", 0));
            JSONObject second = step(0, 1, "Press inclinado en multipower", "2", "Serie 2 de 4", "50", "10", 2.5, true, 150, "Objetivo: 50 kg × 10");
            store.onSnapshot(new JSONObject().put("v", 1).put("sid", "t" + (n++)).put("title", "Push").put("ack", 0)
                .put("done", 0).put("total", 4).put("steps", new JSONArray().put(first).put(second)));
            store.completeSet(first, (String) k[0], (String) k[1], (String) k[2]);
            JSONObject r = store.rest();
            int want = (Integer) k[3];
            String set = r.optString("setText");
            String wantSet = (want > 150 ? "+30 s: al límite · " : "") + "Serie 2 de 4";
            if (r.optLong("total") != want * 1000L || !set.equals(wantSet))
                throw new AssertionError(java.util.Arrays.toString(k) + " → " + r);
            if (n == 1) { prefix = ""; shot(c, "4b-descanso-limite"); }
        }
        store.onSnapshot(null);
    }

    /** Aproximación: sale antes de la serie 1, se marca con un toque y no vuelve. */
    @Test
    public void warmup() throws Exception {
        prefix = "";
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        JSONObject first = step(1, 0, "Hack squat", "1", "Serie 1 de 4", "100", "10", 5, true, 180, "Objetivo: 100 kg × 10")
            .put("warmupText", "Aproxima: 40×5 · 55×4 · 75×3")
            .put("warmup", new JSONArray()
                .put(new JSONObject().put("kg", "40 kg").put("reps", "5"))
                .put(new JSONObject().put("kg", "55 kg").put("reps", "4"))
                .put(new JSONObject().put("kg", "75 kg").put("reps", "3")));
        JSONObject before = step(0, 2, "Aductor máquina", "3", "Serie 3 de 3", "89", "12", 2.27, true, 135, "Objetivo: 89 kg × 12");
        store.onSnapshot(new JSONObject().put("v", 1).put("sid", "w").put("title", "Pierna A").put("ack", 0)
            .put("done", 2).put("total", 19).put("steps", new JSONArray().put(before).put(first)));
        store.completeSet(before, "89", "12", "hard");
        shot(c, "7-descanso-aproxima");
        store.restAction("skip");
        shot(c, "7a-aproximacion");
        findByText(c.get().getWindow().getDecorView(), "✓  Hecha").performClick();
        if (store.warmup(first) != null) throw new AssertionError("la aproximación sigue pendiente");
        ShadowLooper.idleMainLooper(1200, java.util.concurrent.TimeUnit.MILLISECONDS);
        shot(c, "7b-serie");
        if (findByText(c.get().getWindow().getDecorView(), "100 kg × 10") == null) throw new AssertionError("no pasa a la serie 1");
        store.onSnapshot(null);
    }

    /** Portada inventada: colores vivos y zonas claras, para ver si se lee. */
    private static Bitmap cover(boolean light) {
        Bitmap b = Bitmap.createBitmap(300, 300, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        c.drawColor(light ? 0xFFF4EFE4 : 0xFFB0306F);
        p.setColor(light ? 0xFF17A398 : 0xFFFFE08A);
        c.drawCircle(95, 110, 80, p);
        p.setColor(light ? 0xFFEE6C4D : 0xFF1B1140);
        c.drawRect(150, 120, 285, 290, p);
        return b;
    }

    private static JSONObject song(String title, String artist) throws Exception {
        return new JSONObject().put("title", title).put("artist", artist).put("ts", 1);
    }

    private static void touch(MainActivity a, int action, float x, float y) {
        android.view.MotionEvent e = android.view.MotionEvent.obtain(0, android.os.SystemClock.uptimeMillis(), action, x, y, 0);
        a.dispatchTouchEvent(e);
        e.recycle();
    }

    /** De (x1, y) a (x2, y2) pasando por medio, como un dedo. */
    private static void swipe(MainActivity a, float x1, float y1, float x2, float y2) {
        touch(a, android.view.MotionEvent.ACTION_DOWN, x1, y1);
        for (int i = 1; i <= 8; i++) touch(a, android.view.MotionEvent.ACTION_MOVE, x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8);
        touch(a, android.view.MotionEvent.ACTION_UP, x2, y2);
        ShadowLooper.idleMainLooper(400, java.util.concurrent.TimeUnit.MILLISECONDS);
    }

    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    /** Carátula de fondo en todas las pantallas y siguiente canción deslizando a la izquierda. */
    @Test
    public void music() throws Exception {
        prefix = "";
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        MainActivity a = c.get();
        View root = a.getWindow().getDecorView();
        Store store = Store.get(a);
        store.onSnapshot(null);
        store.onSnapshot(snapshot());
        ShadowLooper.idleMainLooper();
        float w = root.getWidth();

        // Sin música, deslizar no hace nada.
        swipe(a, w * 0.8f, w * 0.3f, w * 0.2f, w * 0.3f);
        check(findByText(root, "100 kg × 8") != null, "sigue en la serie");

        Music.set(song("Canción uno", "Artista uno"), cover(false));
        ShadowLooper.idleMainLooper(500, java.util.concurrent.TimeUnit.MILLISECONDS);
        shot(c, "8-musica-serie");
        check(findByText(root, "♪ Canción uno") == null, "el nombre solo sale al pasar canción");

        // Un deslizamiento que empieza en el botón no lo pulsa.
        View done = findByText(root, "✓  Hecha");
        int[] at = new int[2];
        done.getLocationInWindow(at);
        float bx = at[0] + done.getWidth() * 0.7f, by = at[1] + done.getHeight() / 2f;
        swipe(a, bx, by, bx - w * 0.5f, by);
        check(findByText(root, "¿Cómo ha ido?") == null, "deslizar sobre Hecha la ha pulsado");
        shot(c, "8a-pasando");
        // El móvil repite la de antes: no vuelve la carátula vieja.
        Music.set(song("Canción uno", "Artista uno"), cover(false));
        ShadowLooper.idleMainLooper();
        check(findByText(root, "♪ Canción uno") == null, "repite la canción de antes");
        Music.set(song("Una canción con un nombre larguísimo que no cabe", "Artista dos"), cover(true));
        ShadowLooper.idleMainLooper(500, java.util.concurrent.TimeUnit.MILLISECONDS);
        shot(c, "8b-cancion-nueva");
        check(findByText(root, "Artista dos") != null, "sale el nombre de la nueva");
        ShadowLooper.idleMainLooper(2200, java.util.concurrent.TimeUnit.MILLISECONDS);
        shot(c, "8c-serie-clara");

        // Hacia la derecha, en vertical o muy corto: no pasa canción.
        swipe(a, w * 0.3f, w * 0.3f, w * 0.7f, w * 0.3f);
        swipe(a, w * 0.5f, w * 0.7f, w * 0.45f, w * 0.2f);
        swipe(a, w * 0.6f, w * 0.3f, w * 0.48f, w * 0.3f);
        Music.set(song("Canción tres", "Artista tres"), cover(true));
        ShadowLooper.idleMainLooper(500, java.util.concurrent.TimeUnit.MILLISECONDS);
        check(findByText(root, "♪ Canción tres") == null, "no se había pedido pasar canción");

        // Tocar sigue funcionando con música.
        touch(a, android.view.MotionEvent.ACTION_DOWN, bx, by);
        touch(a, android.view.MotionEvent.ACTION_UP, bx, by);
        ShadowLooper.idleMainLooper(300, java.util.concurrent.TimeUnit.MILLISECONDS);
        check(findByText(root, "¿Cómo ha ido?") != null, "tocar Hecha no funciona");
        shot(c, "8d-musica-esfuerzo");
        findByText(root, "Justo").performClick();
        ShadowLooper.idleMainLooper();
        shot(c, "8e-musica-descanso");
        swipe(a, w * 0.8f, w * 0.75f, w * 0.2f, w * 0.75f);
        Music.set(song("Canción cuatro", "Artista cuatro"), cover(false));
        ShadowLooper.idleMainLooper(500, java.util.concurrent.TimeUnit.MILLISECONDS);
        shot(c, "8f-descanso-cancion");
        check(findByText(root, "♪ Canción cuatro") != null, "en el descanso sale el nombre");

        // Para la música: fondo negro.
        Music.set(null, null);
        ShadowLooper.idleMainLooper(300, java.util.concurrent.TimeUnit.MILLISECONDS);
        shot(c, "8g-sin-musica");
        store.onSnapshot(null);
    }

    private static View findByText(View v, String text) {
        if (v instanceof android.widget.TextView && text.contentEquals(((android.widget.TextView) v).getText())) return v;
        if (v instanceof android.view.ViewGroup) {
            android.view.ViewGroup g = (android.view.ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) {
                View r = findByText(g.getChildAt(i), text);
                if (r != null) return r;
            }
        }
        return null;
    }
}
