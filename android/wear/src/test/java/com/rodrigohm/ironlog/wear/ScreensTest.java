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
            .put(step(0, 0, "Press banca plano con barra", "TOP", "Serie 1 de 3", "100", "8", 2.5, true, 240, "Objetivo: 100 kg × 8").put("aim", new JSONArray().put("good").put("hard")).put("pick", "hard"))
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
        store.onMenu(null);
        PhoneLink.connected = null;
        shot(c, "1-sin-entreno");

        store.onSnapshot(snapshot());
        shot(c, "2-serie");

        findByText(c.get().getWindow().getDecorView(), "100 kg × 8").performClick();
        shot(c, "2b-cambiar");
        findByText(c.get().getWindow().getDecorView(), "+").performClick();
        findByText(c.get().getWindow().getDecorView(), "OK").performClick();
        shot(c, "2c-cambiado");
        // El esfuerzo que toca se ve antes de la serie; tocándolo se cambia.
        findByText(c.get().getWindow().getDecorView(), "Justo · 1 o 0  ▾").performClick();
        if (findByText(c.get().getWindow().getDecorView(), "Toca Regular o Justo") == null) throw new AssertionError("no dice qué esfuerzo toca");
        shot(c, "3-esfuerzo");

        View hard = findByText(c.get().getWindow().getDecorView(), "Justo\n1 o 0");
        hard.performClick();
        ShadowLooper.idleMainLooper();
        shot(c, "4-descanso");

        store.restAction("skip");
        shot(c, "5-siguiente");
        right(c.get());
        shot(c, "5a-terminar-a-medias");
        findByText(c.get().getWindow().getDecorView(), "Seguir").performClick();
        ShadowLooper.idleMainLooper();
        if (findByText(c.get().getWindow().getDecorView(), "✓  Hecha") == null) throw new AssertionError("no vuelve a la serie");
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

    /** Fallo: el reloj suma los segundos él solo y dice por qué, sin esperar al móvil. */
    @Test
    public void failAddsRest() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        Store store = Store.get(c.get());
        // kg, reps, esfuerzo, segundos de descanso esperados (150 de base)
        Object[][] cases = {
            { "50", "9", "fail", 180 }, { "50.0", "12", "fail", 180 },
            { "50", "6", "fail", 180 },   // aunque toque bajar el peso
            { "50", "9", "hard", 150 },
            { "52.5", "9", "fail", 180 }, // o lleve otro peso
        };
        int n = 0;
        for (Object[] k : cases) {
            store.onSnapshot(null);
            JSONObject first = step(0, 0, "Press inclinado en multipower", "1", "Serie 1 de 4", "50", "10", 2.5, true, 150, "Objetivo: 50 kg × 10")
                .put("failRest", 30);
            JSONObject second = step(0, 1, "Press inclinado en multipower", "2", "Serie 2 de 4", "50", "10", 2.5, true, 150, "Objetivo: 50 kg × 10");
            store.onSnapshot(new JSONObject().put("v", 1).put("sid", "t" + (n++)).put("title", "Push").put("ack", 0)
                .put("done", 0).put("total", 4).put("steps", new JSONArray().put(first).put(second)));
            store.completeSet(first, (String) k[0], (String) k[1], (String) k[2]);
            JSONObject r = store.rest();
            int want = (Integer) k[3];
            String set = r.optString("setText");
            String wantSet = (want > 150 ? "+30 s: fallo · " : "") + "Serie 2 de 4";
            if (r.optLong("total") != want * 1000L || !set.equals(wantSet))
                throw new AssertionError(java.util.Arrays.toString(k) + " → " + r);
            if (n == 1) { prefix = ""; shot(c, "4b-descanso-fallo"); }
        }
        store.onSnapshot(null);
    }

    private static JSONObject pickStep(int set, String name, String kg, String reps, String pick, String info, String... aim) throws Exception {
        JSONArray a = new JSONArray();
        for (String x : aim) a.put(x);
        return step(0, set, name, String.valueOf(set + 1), "Serie " + (set + 1) + " de 4", kg, reps, 2.5, true, 150, info).put("aim", a).put("pick", pick);
    }

    /** El esfuerzo que toca, antes de la serie: «Hecha» lo guarda y pasa al descanso (Rodrigo, 30/12/2026). */
    @Test
    public void effortBeforeSet() throws Exception { prefix = ""; effortFirst(); }

    @Test
    @Config(sdk = 34, qualifiers = "w192dp-h192dp-round-watch-xhdpi")
    public void effortBeforeSetSmall() throws Exception {
        prefix = "p-";
        org.robolectric.RuntimeEnvironment.setFontScale(1.3f);
        effortFirst();
    }

    private void effortFirst() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        View root = c.get().getWindow().getDecorView();
        JSONObject[] st = {
            pickStep(0, "Press con barra", "60", "10", "good", "Objetivo: 60 kg × 10", "good", "hard"),
            pickStep(1, "Press con barra", "60", "9", "hard", "Objetivo: 60 kg × 9", "good", "hard"),
            pickStep(2, "Extensión por encima de la cabeza", "57.5", "9", "hard", "Fallo: 1 rep menos", "hard"),
        };
        store.onSnapshot(new JSONObject().put("v", 1).put("sid", "pick").put("title", "X").put("ack", 0)
            .put("done", 0).put("total", 12).put("steps", new JSONArray().put(st[0]).put(st[1]).put(st[2])));
        shot(c, "12a-regular");
        check(findByText(root, "Objetivo: 60 kg × 10") == null, "repite el peso que ya sale en grande");
        findByText(root, "✓  Hecha").performClick();
        ShadowLooper.idleMainLooper();
        check(findByText(root, "¿Cómo ha ido?") == null && store.rest() != null, "Hecha no pasa al descanso");
        check("good".equals(lastEffort(store)), "no guarda el esfuerzo puesto");
        check(findByText(root, "Toca Justo · 1 o 0") != null, "en el descanso no sale el esfuerzo de la siguiente");
        shot(c, "12b-descanso");
        // Un segundo toque sin querer no se salta el descanso.
        findByText(root, "Saltar").performClick();
        check(store.rest() != null, "un doble toque se salta el descanso");
        ShadowLooper.idleMainLooper(700, java.util.concurrent.TimeUnit.MILLISECONDS);
        findByText(root, "Saltar").performClick();
        ShadowLooper.idleMainLooper();
        // No salió así: tocándolo se elige otro, y se guarda con ese.
        findByText(root, "Justo · 1 o 0  ▾").performClick();
        shot(c, "12c-cambiar");
        check(findByText(root, "Fácil\n+3") != null && findByText(root, "Regular\n2") != null, "faltan las reps que quedan");
        findByText(root, "Fallo\nno salió").performClick();
        ShadowLooper.idleMainLooper();
        check("fail".equals(lastEffort(store)) && store.rest() != null, "no guarda el elegido");
        shot(c, "12d-descanso-largo");
        store.restAction("skip");
        ShadowLooper.idleMainLooper();
        check(findByText(root, "Fallo: 1 rep menos") != null, "se pierde el aviso");
        shot(c, "12e-aviso-largo");
        store.onSnapshot(null);
    }

    private static String lastEffort(Store store) throws Exception {
        java.lang.reflect.Field f = Store.class.getDeclaredField("pending");
        f.setAccessible(true);
        JSONArray a = (JSONArray) f.get(store);
        for (int i = a.length() - 1; i >= 0; i--) if ("set".equals(a.optJSONObject(i).optString("type"))) return a.optJSONObject(i).optString("effort");
        return "";
    }

    /** Descarga o móvil sin actualizar: no hay esfuerzo puesto y se pregunta después, como siempre. */
    @Test
    public void asksAfterWithoutPick() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        View root = c.get().getWindow().getDecorView();
        JSONObject one = step(0, 0, "Press con barra", "1", "Serie 1 de 2", "60", "9", 2.5, true, 150, "Objetivo: 60 kg × 9");
        store.onSnapshot(new JSONObject().put("v", 1).put("sid", "old").put("title", "X").put("ack", 0)
            .put("done", 0).put("total", 2).put("steps", new JSONArray().put(one)));
        ShadowLooper.idleMainLooper();
        check(findByText(root, "Objetivo: 60 kg × 9") != null, "sin esfuerzo, el objetivo sigue saliendo");
        findByText(root, "✓  Hecha").performClick();
        check(findByText(root, "¿Cómo ha ido?") != null, "no pregunta el esfuerzo");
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
            .put("warmupText", "Aproxima: 40×5 · 55×4 · 75×3").put("pick", "good")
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

    private static JSONObject menu(long ts, int next, JSONArray recent, String... names) throws Exception {
        JSONArray days = new JSONArray();
        for (int i = 0; i < names.length; i++) {
            JSONArray steps = new JSONArray()
                .put(step(0, 0, "Ejercicio " + names[i], "1", "Serie 1 de 2", "50", "10", 2.5, true, 120, "Objetivo: 50 kg × 10"))
                .put(step(0, 1, "Ejercicio " + names[i], "2", "Serie 2 de 2", "50", "9", 2.5, true, 120, "Objetivo: 50 kg × 9"));
            JSONObject plan = new JSONObject().put("v", 1).put("title", names[i]).put("done", 0).put("total", 2).put("steps", steps);
            days.put(new JSONObject().put("day", i).put("name", names[i]).put("plan", plan).put("session", new JSONObject().put("workoutId", i).put("exercises", new JSONArray())));
        }
        return new JSONObject().put("v", 1).put("ts", ts).put("app", version()).put("next", next).put("count", names.length).put("goal", 5).put("recent", recent).put("days", days);
    }

    /** La versión de este APK: en GitHub no es la 1, y con un móvil más antiguo el menú cambia. */
    private static int version() throws Exception {
        android.content.Context c = org.robolectric.RuntimeEnvironment.getApplication();
        return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
    }

    private static JSONObject did(String date, int day) throws Exception { return new JSONObject().put("date", date).put("day", day); }

    private static View see(View root, String text) {
        ShadowLooper.idleMainLooper();
        View v = findByText(root, text);
        if (v == null) throw new AssertionError("no se ve: " + text);
        return v;
    }

    private static JSONObject phone(String sid, long ack, int done) throws Exception {
        JSONArray steps = new JSONArray();
        if (done < 1) steps.put(step(0, 0, "Del móvil", "1", "Serie 1 de 2", "50", "10", 2.5, true, 120, ""));
        if (done < 2) steps.put(step(0, 1, "Del móvil", "2", "Serie 2 de 2", "47.5", "9", 2.5, true, 120, ""));
        return new JSONObject().put("v", 1).put("sid", sid).put("ack", ack).put("done", done).put("total", 2).put("steps", steps);
    }

    /** Cuántos puntos de la pantalla son justo de ese color. */
    private static int count(ActivityController<MainActivity> c, int color) {
        ShadowLooper.idleMainLooper();
        View root = c.get().getWindow().getDecorView();
        int w = root.getWidth(), h = root.getHeight(), n = 0;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        root.draw(new Canvas(bmp));
        int[] px = new int[w * h];
        bmp.getPixels(px, 0, w, 0, 0, w, h);
        for (int x : px) if (x == color) n++;
        return n;
    }

    private void only(ActivityController<MainActivity> c, String name, int yes, int no) throws Exception {
        shot(c, name);
        check(count(c, yes) > 40, name + ": no se ve el color elegido");
        check(count(c, no) == 0, name + ": queda el otro color");
    }

    /** El color elegido en el móvil, en todas las pantallas; sin él, el naranja. */
    @Test
    public void colores() throws Exception {
        prefix = "";
        org.robolectric.util.ReflectionHelpers.setStaticField(Store.class, "instance", null);
        final int orange = 0xFFFF4500, blue = 0xFF2F6BFF;
        String[] names = { "Pierna A", "Push", "Pull" };
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        View root = c.get().getWindow().getDecorView();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        PhoneLink.connected = true;
        store.onMenu(menu(1, 0, new JSONArray(), names));
        only(c, "10a-naranja", orange, blue);
        store.onMenu(menu(2, 0, new JSONArray(), names).put("accent", "#2f6bff"));
        only(c, "10b-menu", blue, orange);
        PhoneLink.connected = false;
        store.onMenu(menu(3, 0, new JSONArray(), names).put("accent", "#2f6bff"));
        only(c, "10c-sin-movil", blue, orange);
        see(root, "Empezar sin móvil").performClick();
        see(root, "Empezar").performClick();
        only(c, "10d-serie", blue, orange);
        store.completeSet(store.steps().get(0), "50", "10", "good");
        only(c, "10e-descanso", blue, orange);
        store.restAction("skip");
        store.onMenu(null); // cierra sesión en el móvil: el color se queda
        only(c, "10f-serie-2", blue, orange);
        store.onMenu(menu(4, 0, new JSONArray(), names).put("accent", "azulado"));
        only(c, "10g-raro", orange, blue);
        store.finishSession(true);
    }

    /** Fondo, apoyo y acento del móvil: letra negra en los botones y tarjetas a juego. */
    @Test
    public void tresColores() throws Exception {
        prefix = "";
        org.robolectric.util.ReflectionHelpers.setStaticField(Store.class, "instance", null);
        final int yellow = 0xFFFFD02E, sky = 0xFFA9CBE8, card = 0xFF222B36, blue = 0xFF2F6BFF;
        String[] names = { "Pierna A", "Push", "Pull" };
        JSONObject colors = new JSONObject().put("accent", "#ffd02e").put("second", "#a9cbe8").put("card", "#222b36");
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        View root = c.get().getWindow().getDecorView();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        PhoneLink.connected = true;
        store.onMenu(menu(1, 0, new JSONArray(), names).put("accent", "#2f6bff").put("colors", colors));
        only(c, "11a-menu", yellow, blue);
        check(((android.widget.TextView) see(root, "Empezar")).getCurrentTextColor() == 0xFF0A0A0A, "letra negra sobre el acento");
        see(root, "Empezar").performClick();
        only(c, "11b-serie", yellow, blue);
        check(count(c, sky) > 5, "11b: no se ve el color de apoyo");
        store.completeSet(store.steps().get(0), "50", "10", "good");
        only(c, "11c-descanso", yellow, blue);
        check(count(c, card) > 40, "11c: no se ve la tarjeta");
        store.onMenu(menu(2, 0, new JSONArray(), names).put("accent", "#2f6bff")); // un móvil sin actualizar
        only(c, "11d-movil-viejo", blue, yellow);
        store.finishSession(true);
    }

    @Test
    public void menuScreens() throws Exception { menuAll(""); }

    @Test
    @Config(sdk = 34, qualifiers = "w192dp-h192dp-round-watch-xhdpi")
    public void menuSmall() throws Exception {
        org.robolectric.RuntimeEnvironment.setFontScale(1.3f);
        menuAll("p-");
    }

    private void menuAll(String pre) throws Exception {
        prefix = pre;
        org.robolectric.util.ReflectionHelpers.setStaticField(Store.class, "instance", null); // sin restos de otra prueba
        String[] names = { "Pierna A", "Push", "Pull", "Pierna B", "Upper" };
        String today = Store.today();
        java.time.LocalDate mon = java.time.LocalDate.now().with(java.time.DayOfWeek.MONDAY);
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        View root = c.get().getWindow().getDecorView();
        Store store = Store.get(c.get());
        store.onSnapshot(null);
        PhoneLink.connected = true;
        store.onMenu(null);
        shot(c, "9-sin-rutina");
        see(root, "Abre Iron Log en el móvil y tus entrenos aparecerán aquí.");
        JSONArray before = new JSONArray().put(did(mon.minusDays(3).toString(), 1)).put(did(mon.minusDays(4).toString(), 0));
        store.onMenu(menu(1, 2, before, names));
        shot(c, "9a-menu-lunes");
        see(root, "Esta semana: 0 de 5");
        see(root, "Pull");

        // Otro día → elegido → empezar.
        see(root, "Otro día ›").performClick();
        shot(c, "9b-otro-dia");
        if (findByText(root, "Pull") != null && findByText(root, "Pull").isShown()) throw new AssertionError("el que toca no va en la lista");
        see(root, "Upper").performClick();
        shot(c, "9c-elegido");
        see(root, "HAS ELEGIDO");
        see(root, "Otro día ›").performClick();
        see(root, "Pull").performClick();
        see(root, "TE TOCA");

        // Sin móvil.
        PhoneLink.connected = false;
        store.onMenu(menu(2, 2, before, names));
        shot(c, "9d-sin-movil");
        see(root, "Conecta tu móvil");
        see(root, "Empezar sin móvil").performClick();
        shot(c, "9e-menu-sin-movil");
        see(root, "Empezar").performClick();
        see(root, "Ejercicio Pull");
        String sid = "2-" + today;

        // El móvil aún no lo sabe: ni un borrado ni otro entreno suyo cortan el de aquí.
        store.onSnapshot(null);
        store.onSnapshot(phone("1-" + today, 0, 0));
        store.onSnapshot(phone(sid, 0, 0));
        see(root, "Ejercicio Pull");
        store.completeSet(store.steps().get(0), "50", "10", "fail");
        store.restAction("skip");
        see(root, "Serie 2 de 2");
        check(store.doneCount() == 1, "cuenta la serie");
        // Ya lo sabe: ahora manda él (peso ajustado).
        long ack = System.currentTimeMillis() + 5;
        Thread.sleep(20);
        store.onSnapshot(phone(sid, ack, 1));
        see(root, "Del móvil");
        see(root, "47,5 kg × 9");
        check(store.doneCount() == 1, "serie contada dos veces");
        store.completeSet(store.steps().get(0), "47.5", "9", "good");
        store.restAction("skip");
        see(root, "Entreno completo");
        see(root, "Terminar").performClick();
        shot(c, "9f-hecho-hoy");
        see(root, "✓ Pull, hecho hoy");
        see(root, "Pierna B");
        // Copia atrasada: no lo reabre. El móvil borra: sigue el menú.
        store.onSnapshot(phone(sid, ack, 1));
        check(!store.hasSession(), "se ha reabierto un entreno terminado");
        store.onSnapshot(null);
        // El móvil manda un menú de antes de guardarlo, y luego el bueno.
        store.onMenu(menu(3, 2, before, names));
        see(root, "✓ Pull, hecho hoy");
        check(store.weekDone() == 1, "semana " + store.weekDone());
        store.onMenu(menu(4, 3, new JSONArray().put(did(today, 2)).put(before.get(0)), names));
        PhoneLink.connected = true;
        store.onMenu(menu(5, 3, new JSONArray().put(did(today, 2)).put(before.get(0)), names));
        shot(c, "9g-hecho-guardado");
        check(store.weekDone() == 1, "contado dos veces");
        see(root, "Esta semana: 1 de 5");
        for (JSONObject d : store.menuDays()) check(d.optInt("day") != 2, "se puede repetir el de hoy");

        // Empezar por error y salir: no cuenta como hecho y se puede volver a empezar.
        MainActivity act = c.get();
        see(root, "Empezar").performClick();
        see(root, "Para salir, desliza →");
        right(act);
        shot(c, "9h-salir");
        see(root, "Salir sin guardar").performClick();
        see(root, "LO SIGUIENTE");
        check(store.weekDone() == 1, "cuenta uno vacío");

        // Descartar con series: pide confirmar, y no cuenta como hecho.
        see(root, "Empezar").performClick();
        see(root, "Ejercicio Pierna B");
        store.completeSet(store.steps().get(0), "50", "10", "good");
        right(act);
        shot(c, "9j-menu-salir");
        see(root, "Descartar").performClick();
        shot(c, "9k-descartar");
        see(root, "Se pierde la serie hecha.");
        see(root, "Volver").performClick();
        see(root, "Guardar y terminar");
        see(root, "Descartar").performClick();
        see(root, "Descartar").performClick();
        check(!store.hasSession() && store.weekDone() == 1, "descartado cuenta como hecho");
        see(root, "Pierna B");

        // Hecho aquí y borrado luego en el móvil: deja de contar en cuanto el móvil lo sabe.
        see(root, "Empezar").performClick();
        store.completeSet(store.steps().get(0), "50", "10", "good");
        store.finishSession(false);
        see(root, "✓ Pierna B, hecho hoy");
        JSONArray old = new JSONArray().put(did(today, 2)).put(before.get(0));
        store.onMenu(menu(6, 4, new JSONArray().put(did(today, 3)).put(did(today, 2)).put(before.get(0)), names));
        store.onMenu(menu(7, 3, old, names));
        see(root, "✓ Pull, hecho hoy");
        see(root, "Pierna B");
        see(root, "Empezar").performClick();
        store.completeSet(store.steps().get(0), "50", "10", "good");
        store.finishSession(false);
        store.onMenu(menu(8, 3, old, names)); // de antes de enterarse
        see(root, "✓ Pierna B, hecho hoy");
        store.onMenu(menu(9, 3, old, names).put("ack", System.currentTimeMillis() + 1000));
        see(root, "✓ Pull, hecho hoy");
        // App del móvil antigua.
        store.onMenu(menu(10, 3, old, names).put("app", 0));
        shot(c, "9l-movil-antiguo");
        see(root, "Actualiza Iron Log en el móvil");
        store.onMenu(menu(11, 3, old, names));

        // En el descanso: el menú se queda quieto; se cierra deslizando a la izquierda o con atrás.
        see(root, "Empezar").performClick();
        store.completeSet(store.steps().get(0), "50", "10", "good");
        see(root, "Saltar");
        right(act);
        View save = see(root, "Guardar y terminar");
        ShadowLooper.idleMainLooper(2, java.util.concurrent.TimeUnit.SECONDS);
        check(see(root, "Guardar y terminar") == save, "el menú se repinta solo y se pierden toques");
        swipe(act, root.getWidth() * 0.8f, root.getHeight() / 2f, root.getWidth() * 0.2f, root.getHeight() / 2f);
        see(root, "Saltar");
        act.onBackPressed();
        see(root, "Guardar y terminar");
        act.onBackPressed();
        see(root, "Saltar");
        right(act);
        see(root, "Guardar y terminar").performClick();
        see(root, "✓ Pierna B, hecho hoy");

        // Desde la aproximación, empezado en el móvil: el móvil lo descarta.
        JSONObject warm = phone("4-" + today, 0, 0);
        warm.getJSONArray("steps").getJSONObject(0).put("warmup", new JSONArray().put(new JSONObject().put("kg", "4 sin lastre").put("reps", "5")));
        store.onSnapshot(warm);
        see(root, "Aproximación");
        right(act);
        see(root, "Salir sin guardar").performClick();
        see(root, "Descartando en el móvil…");
        store.onSnapshot(null);
        // En "Otro día", vuelve al menú; en el menú, cierra la app.
        see(root, "Otro día ›").performClick();
        right(act);
        see(root, "Empezar");
        check(!act.isFinishing(), "se cierra desde la lista");
        // Uno empezado en el móvil: como siempre.
        store.onSnapshot(phone("4-" + today, 0, 0));
        see(root, "Del móvil");
        store.finishSession(false);
        see(root, "Guardando en el móvil…");
        store.onSnapshot(null);
        see(root, "Empezar");
        // Nombre largo.
        store.onMenu(menu(19, 0, new JSONArray(), "Torso pesado con énfasis en espalda", "B"));
        shot(c, "9i-nombre-largo");
        right(act);
        check(act.isFinishing(), "en el menú, deslizar no cierra la app");
        store.onMenu(null);
        PhoneLink.connected = null;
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

    private static void right(MainActivity a) {
        View v = a.getWindow().getDecorView();
        swipe(a, v.getWidth() * 0.2f, v.getHeight() / 2f, v.getWidth() * 0.8f, v.getHeight() / 2f);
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
        check(store.rest() == null, "deslizar sobre Hecha la ha pulsado");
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
        shot(c, "8h-musica-salir");
        swipe(a, w * 0.7f, w * 0.3f, w * 0.3f, w * 0.3f); // cierra el menú, no pasa canción
        check(findByText(root, "Guardar y terminar") == null, "el menú no se cierra");
        swipe(a, w * 0.5f, w * 0.7f, w * 0.45f, w * 0.2f);
        swipe(a, w * 0.6f, w * 0.3f, w * 0.48f, w * 0.3f);
        Music.set(song("Canción tres", "Artista tres"), cover(true));
        ShadowLooper.idleMainLooper(500, java.util.concurrent.TimeUnit.MILLISECONDS);
        check(findByText(root, "♪ Canción tres") == null, "no se había pedido pasar canción");

        // Tocar sigue funcionando con música.
        touch(a, android.view.MotionEvent.ACTION_DOWN, bx, by);
        touch(a, android.view.MotionEvent.ACTION_UP, bx, by);
        ShadowLooper.idleMainLooper(300, java.util.concurrent.TimeUnit.MILLISECONDS);
        check(store.rest() != null, "tocar Hecha no funciona");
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
