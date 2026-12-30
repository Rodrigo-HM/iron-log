package com.rodrigohm.ironlog.wear;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import com.rodrigohm.ironlog.shared.SetAction;

import org.json.JSONObject;

/**
 * Pantalla del reloj. Estados:
 *  - sin entreno: el menú (el entreno que toca, "Empezar" y la semana en el
 *    borde), "Otro día" con los demás, o "Conecta tu móvil" si no está;
 *  - aproximación (antes de la serie 1 de los principales): los pesos juntos y
 *    "Hecha", que se pone en verde un momento y pasa a la serie;
 *  - serie: ejercicio, objetivo, kg y reps con − / + y "Hecha";
 *  - esfuerzo (básicos y compuestos): Fácil / Regular / Justo / Fallo, con el que toca marcado;
 *  - descanso: cuenta atrás grande, lo siguiente y −30 / +30 / Saltar;
 *  - salir: deslizando a la derecha, guardar, descartar o seguir;
 *  - fin: "Terminar" y
 *    "Guardando…" hasta que el móvil guarda el entreno.
 * Arriba, siempre la hora. Si suena música en el móvil, su carátula de fondo y
 * deslizar a la izquierda pasa de canción (a la derecha es salir de la app).
 * Las decisiones (orden, pesos propuestos, descansos) las toma el móvil: el
 * reloj solo enseña y apunta. Así casi nunca hará falta actualizarlo.
 */
public class MainActivity extends Activity implements Store.Listener {

    static volatile boolean visible = false;

    private static final int BG = Color.BLACK;
    private static final int TEXT = Color.WHITE;
    private static final int DIM = 0xFF9A9A9A;
    private static final int GREEN = 0xFF4ADE80;
    private static final int RED = 0xFFC62828;
    private static final long WARMUP_FLASH_MS = 900;

    private Store store;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private FrameLayout root;
    private ArtView art;
    private TextView clock;
    /** Tamaño relativo de la pantalla (1 = 225 dp, la del Galaxy Watch de 44 mm). */
    private float k = 1f;
    private LinearLayout column;
    private WeekRing week;
    private android.widget.ScrollView list; // "Otro día", o null

    // Menú.
    private int chosenDay = -1;      // día elegido en "Otro día", o -1 (el que toca)
    private boolean noPhone = false; // ha elegido empezar sin el móvil
    private int phoneTicks = 0;

    // Serie que se está editando.
    private String stepKey = null;
    private JSONObject planned;     // la serie tal y como la propuso el móvil
    private String kg = "";
    private String reps = "";
    private boolean askingEffort = false;
    private long setAt = -1000; // cuándo se apuntó la última serie
    private boolean editing = false;
    private int editField = 0; // 0 = kg, 1 = reps
    private boolean exitMenu = false;    // menú de salir
    private boolean discarding = false;  // "¿Descartar el entreno?"
    private boolean warmupFlash = false; // "Aproximación hecha" en pantalla

    // Descanso: vistas que se refrescan cada segundo.
    private RingView ring;
    private boolean showingRest = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = Store.get(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        // Todo se dibuja a escala de la pantalla y sin el tamaño de letra del
        // sistema: así cabe entero en la esfera, sin tener que desplazarse.
        android.util.DisplayMetrics m = getResources().getDisplayMetrics();
        float sizeDp = Math.min(m.widthPixels, m.heightPixels) / m.density;
        k = Math.max(0.7f, Math.min(1.15f, sizeDp / 225f));
        column = new LinearLayout(this) {
            @Override
            protected void onMeasure(int w, int h) {
                // Con su alto de verdad, aunque no quepa: así fit() sabe cuánto encogerlo.
                super.onMeasure(w, MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED));
            }
        };
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        art = new ArtView(this);
        root.addView(art, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        week = new WeekRing(this);
        week.setVisibility(View.GONE);
        root.addView(week, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(column, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        clock = text("", 13, TEXT, true);
        clock.setShadowLayer(dp(3), 0, dp(1), 0xB0000000);
        FrameLayout.LayoutParams cl = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        cl.topMargin = dp(7);
        root.addView(clock, cl);
        // Si aun así no cabe (nombres muy largos), se encoge un poco.
        root.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, orr, ob) -> fit());
        column.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, orr, ob) -> fit());
        setContentView(root);

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        store.addListener(this);
        Music.listen(this::onMusic);
        art.set(Music.art());
        showClock();
        PhoneLink.refresh(this);
        PhoneLink.checkPhone(this, this::onPhone);
        render();
        handler.post(tick);
    }

    @Override
    protected void onPause() {
        visible = false;
        store.removeListener(this);
        Music.listen(null);
        handler.removeCallbacks(endSong);
        handler.removeCallbacks(skipTimeout);
        songUntil = 0;
        skipping = false;
        handler.removeCallbacks(tick);
        handler.removeCallbacks(endFlash);
        warmupFlash = false;
        chosenDay = -1;
        noPhone = false;
        closeList();
        resetColumn();
        super.onPause();
    }

    @Override
    public void onChange() {
        render();
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            showClock();
            // En el menú, cada 2 s se mira si el móvil sigue ahí.
            if (!store.hasSession() && ++phoneTicks % 8 == 0) PhoneLink.checkPhone(MainActivity.this, MainActivity.this::onPhone);
            JSONObject r = store.rest();
            if (showingRest) {
                if (r == null) {
                    // Terminó (o lo saltaron desde el móvil).
                    render();
                } else if (ring != null) {
                    long left = r.optLong("endAt") - System.currentTimeMillis();
                    ring.set(left, r.optLong("total", 1));
                }
            } else if (r != null && !exitMenu) {
                render();
            }
            handler.postDelayed(this, 250);
        }
    };

    // ─── Pintado ────────────────────────────────────────────────────────

    /** Lo de en medio, por debajo de la hora; si no cabe, se encoge un poco. */
    private void fit() {
        int avail = root.getHeight();
        int h = column.getHeight() - column.getPaddingTop() - column.getPaddingBottom();
        if (avail <= 0 || h <= 0) return;
        float top = dp(25), bottom = dp(5);
        float scale = Math.min(1f, (avail - top - bottom) / h);
        // Centrado, y solo se baja lo justo para no pisar la hora.
        float off = (column.getPaddingTop() - column.getPaddingBottom()) / 2f * scale;
        float down = Math.max(0, top - (avail - h * scale) / 2f) - off;
        if (Math.abs(column.getScaleX() - scale) > 0.01f) {
            column.setScaleX(scale);
            column.setScaleY(scale);
        }
        if (Math.abs(column.getTranslationY() - down) > 0.5f) column.setTranslationY(down);
    }

    private void showClock() {
        boolean h24 = android.text.format.DateFormat.is24HourFormat(this);
        String now = android.text.format.DateFormat.format(h24 ? "HH:mm" : "h:mm", System.currentTimeMillis()).toString();
        if (!now.contentEquals(clock.getText())) clock.setText(now);
    }

    // ─── Música ─────────────────────────────────────────────────────────

    private static final long SONG_MS = 2000;
    private long songUntil = 0;       // el nombre de la canción, en pantalla hasta entonces
    private boolean skipping = false; // se ha pedido la siguiente y aún no ha llegado
    private String skipFrom = "";

    private int dim() { return art != null && art.has() ? 0xFFDCDCDC : DIM; }
    private int card() { return art != null && art.has() ? 0xC8141414 : store.card(); }
    private int secondText() { return art != null && art.has() ? light(store.second()) : store.second(); }
    private int accent() { return store.accent(); }
    /** El color, aclarado: se lee encima de la carátula. */
    private static int light(int c) {
        return Color.rgb((int) (Color.red(c) * .4f + 153), (int) (Color.green(c) * .4f + 153), (int) (Color.blue(c) * .4f + 153));
    }
    private boolean showSong() { return Music.on() && System.currentTimeMillis() < songUntil; }

    private static String song() { return Music.title() + "\n" + Music.artist(); }

    private String artOf = ""; // canción de la carátula en pantalla

    private void onMusic() {
        // Mientras llega la siguiente, el móvil aún puede repetir la de antes.
        if (skipping && Music.on() && song().equals(skipFrom)) return;
        // Primero llega una miniatura y luego la buena: esta la sustituye sin parpadeo.
        art.set(Music.art(), song().equals(artOf));
        artOf = song();
        if (skipping) {
            skipping = false;
            handler.removeCallbacks(skipTimeout);
            if (Music.on() && !Music.title().isEmpty()) {
                songUntil = System.currentTimeMillis() + SONG_MS;
                handler.removeCallbacks(endSong);
                handler.postDelayed(endSong, SONG_MS + 20);
            }
        }
        render();
    }

    private final Runnable endSong = () -> { songUntil = 0; render(); };

    /** No ha cambiado de canción (era la última, o el móvil está lejos): vuelve la carátula. */
    private final Runnable skipTimeout = () -> {
        skipping = false;
        art.set(Music.art());
        render();
    };

    private void nextSong() {
        root.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
        skipping = true;
        skipFrom = song();
        songUntil = 0;
        art.leave();
        store.nextSong();
        handler.removeCallbacks(skipTimeout);
        handler.postDelayed(skipTimeout, 6000);
    }

    // Deslizar: a la izquierda, siguiente canción; a la derecha, el menú de salir
    // (fuera del entreno, cierra la app como en cualquier reloj). Se mira antes
    // que los botones: si es un deslizamiento, el botón donde empezó no se pulsa.
    private float downX, downY;
    private int swiping = 0; // -1 izquierda, 1 derecha
    private boolean swipeOff = false;

    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent ev) {
        float dx = ev.getX() - downX, dy = ev.getY() - downY;
        switch (ev.getActionMasked()) {
            case android.view.MotionEvent.ACTION_DOWN:
                downX = ev.getX();
                downY = ev.getY();
                swiping = 0;
                swipeOff = false;
                break;
            case android.view.MotionEvent.ACTION_MOVE:
                if (swiping != 0) {
                    if (swiping < 0 && !exitMenu) art.drag(dx);
                    return true;
                }
                if (!swipeOff && Math.abs(dy) > dp(16) && Math.abs(dy) > Math.abs(dx)) swipeOff = true;
                if (!swipeOff && Math.abs(dx) > dp(14) && Math.abs(dx) > 1.5f * Math.abs(dy)) {
                    boolean left = dx < 0;
                    if (left && !exitMenu && (!Music.on() || !store.hasSession())) {
                        swipeOff = true;
                        break;
                    }
                    swiping = left ? -1 : 1;
                    android.view.MotionEvent cancel = android.view.MotionEvent.obtain(ev);
                    cancel.setAction(android.view.MotionEvent.ACTION_CANCEL);
                    super.dispatchTouchEvent(cancel);
                    cancel.recycle();
                    if (left && !exitMenu) art.drag(dx);
                    return true;
                }
                break;
            case android.view.MotionEvent.ACTION_UP:
            case android.view.MotionEvent.ACTION_CANCEL:
                if (swiping != 0) {
                    boolean far = ev.getActionMasked() == android.view.MotionEvent.ACTION_UP && dx * swiping > dp(45);
                    boolean left = swiping < 0;
                    swiping = 0;
                    if (left && exitMenu) {
                        if (far) closeExit();
                    } else if (left) {
                        if (far) nextSong();
                        else art.back();
                    } else if (far) {
                        goBack();
                    }
                    return true;
                }
                break;
            default:
                if (swiping != 0) return true;
        }
        return super.dispatchTouchEvent(ev);
    }

    /** Deslizar a la derecha o el botón de atrás del reloj. */
    private void goBack() {
        if (list != null) {
            closeList();
            render();
        } else if (store.hasSession() && !store.isFinishing()) {
            if (discarding) { discarding = false; render(); }
            else if (exitMenu) closeExit();
            else openExit();
        } else {
            finish();
        }
    }

    @Override
    public void onBackPressed() { goBack(); }

    private void openExit() {
        root.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
        exitMenu = true;
        discarding = false;
        handler.removeCallbacks(endFlash);
        warmupFlash = false;
        resetColumn();
        render();
        column.setTranslationX(-root.getWidth() * 0.5f);
        column.animate().translationX(0).setStartDelay(0).setDuration(180);
    }

    private void closeExit() {
        exitMenu = false;
        discarding = false;
        render();
    }

    /** Las dos líneas de arriba: lo de siempre o, tras pasar canción, su nombre. */
    private void heading(TextView first, TextView second) {
        if (showSong()) {
            first = text("♪ " + Music.title(), 13, TEXT, true);
            first.setMaxLines(1);
            first.setEllipsize(android.text.TextUtils.TruncateAt.END);
            first.setPadding(dp(4), 0, dp(4), 0);
            second = text(Music.artist().isEmpty() ? " " : Music.artist(), 12, dim(), false);
            second.setMaxLines(1);
            second.setEllipsize(android.text.TextUtils.TruncateAt.END);
        }
        column.addView(first);
        column.addView(second);
    }

    private void render() {
        // La respuesta del móvil no corta la animación.
        if (warmupFlash && store.hasSession() && !store.isFinishing()) return;
        column.removeAllViews();
        ring = null;
        showingRest = false;
        int pad = dp(22);
        column.setPadding(pad, dp(12), pad, dp(12));

        if (!store.hasSession()) {
            exitMenu = false;
            stepKey = null;
            renderNoSession();
            return;
        }
        week.setVisibility(View.GONE);
        closeList();
        if (store.isFinishing()) {
            exitMenu = false;
            renderFinishing();
            return;
        }
        if (exitMenu) {
            renderExit(store.steps().size());
            return;
        }
        JSONObject rest = store.rest();
        if (rest != null) {
            renderRest(rest);
            return;
        }
        List<JSONObject> steps = store.steps();
        if (steps.isEmpty()) {
            renderFinished();
            return;
        }
        JSONObject step = steps.get(0);
        String key = step.optInt("ex") + ":" + step.optInt("set");
        if (!key.equals(stepKey)) {
            stepKey = key;
            kg = step.optString("kg", "");
            reps = step.optString("reps", "");
            askingEffort = false;
            editing = false;
            planned = step;
        } else if (planned != step && !editing && !askingEffort
            && kg.equals(planned.optString("kg", "")) && reps.equals(planned.optString("reps", ""))) {
            // Ha llegado el peso ajustado con la serie ya en pantalla (y no lo ha cambiado a mano).
            kg = step.optString("kg", "");
            reps = step.optString("reps", "");
            planned = step;
        }
        org.json.JSONArray warmup = store.warmup(step);
        if (warmup != null) renderWarmup(step, warmup);
        else if (askingEffort) renderEffort(step);
        else if (editing) renderEdit(step);
        else renderSet(step);
    }

    // ─── Menú ───────────────────────────────────────────────────────────

    private void onPhone() {
        if (Boolean.TRUE.equals(PhoneLink.connected)) {
            noPhone = false;
            PhoneLink.refresh(this); // por si ha cambiado algo mientras no estaba
        }
        if (visible && !store.hasSession()) render();
    }

    private void renderNoSession() {
        boolean away = Boolean.FALSE.equals(PhoneLink.connected);
        List<JSONObject> days = store.menuDays();
        boolean menu = !days.isEmpty() && (!away || noPhone);
        week.setVisibility(menu && list == null ? View.VISIBLE : View.GONE);
        if (menu) {
            if (list == null) renderMenu(days, away);
            return;
        }
        closeList();
        column.setGravity(Gravity.CENTER);
        if (away) renderNoPhone(!days.isEmpty());
        else renderNoMenu();
    }

    /** El entreno que toca (o el elegido) y "Empezar". */
    private void renderMenu(List<JSONObject> days, boolean away) {
        column.setGravity(Gravity.CENTER);
        JSONObject day = days.get(0);
        for (JSONObject d : days) if (d.optInt("day") == chosenDay) day = d;
        boolean chosen = day != days.get(0);
        String done = store.doneToday();
        boolean rest = done != null && !chosen; // ya ha entrenado hoy

        if (rest) {
            TextView t = text("✓ " + done + ", hecho hoy", 12, GREEN, true);
            oneLine(t);
            column.addView(t);
            space(3);
        }
        TextView over = text(away ? "SIN MÓVIL" : chosen ? "HAS ELEGIDO" : rest ? "LO SIGUIENTE" : "TE TOCA", 10, DIM, true);
        over.setLetterSpacing(0.08f);
        column.addView(over);
        TextView name = text(day.optString("name"), rest ? 24 : 27, TEXT, true);
        oneLine(name);
        name.setAutoSizeTextTypeUniformWithConfiguration(Math.round(px(14)), Math.round(px(rest ? 24 : 27)), 1, TypedValue.COMPLEX_UNIT_PX);
        column.addView(name, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(rest ? 30 : 34)));
        int n = store.weekDone(), goal = store.weekGoal();
        week.set(n, goal);
        if (store.phoneOutdated()) column.addView(text("Actualiza Iron Log en el móvil", 11, store.second(), false));
        else if (rest && store.waitingPhone()) column.addView(text("Ábrelo en el móvil para guardarlo", 11, DIM, false));
        else column.addView(text(n > goal ? "Esta semana: " + n : "Esta semana: " + n + " de " + goal, 11, n > 0 ? GREEN : DIM, false));
        space(8);
        TextView go = button("Empezar", rest ? store.card() : accent(), rest ? TEXT : store.onAccent(), 44);
        JSONObject start = day;
        go.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
            chosenDay = -1;
            store.startDay(start);
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(138), dp(44));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(go, lp);
        if (days.size() > 1) {
            TextView other = text("Otro día ›", 12, TEXT, true);
            other.setPadding(dp(16), dp(8), dp(16), dp(6));
            other.setOnClickListener(v -> openList());
            column.addView(other);
        }
    }

    /** "Otro día": la lista de los demás, con desplazamiento. Al tocar uno vuelve al menú con él. */
    private void openList() {
        closeList();
        LinearLayout in = new LinearLayout(this);
        in.setOrientation(LinearLayout.VERTICAL);
        in.setPadding(dp(26), dp(2), dp(26), dp(34));
        in.addView(text("Otro día", 12, DIM, true));
        List<JSONObject> days = store.menuDays();
        for (JSONObject d : days) {
            boolean current = chosenDay < 0 ? d == days.get(0) : d.optInt("day") == chosenDay;
            if (!current) in.addView(row(d.optString("name"), store.card(), d.optInt("day")), rowParams());
        }
        in.addView(row("← Volver", BG, chosenDay), rowParams());
        list = new android.widget.ScrollView(this);
        list.setVerticalScrollBarEnabled(false);
        list.addView(in);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        lp.topMargin = dp(26); // por debajo de la hora
        root.addView(list, lp);
        column.setVisibility(View.GONE);
        week.setVisibility(View.GONE);
    }

    private TextView row(String name, int bg, int day) {
        TextView b = button(name, bg, TEXT, 40);
        oneLine(b);
        b.setPadding(dp(12), 0, dp(12), 0);
        b.setOnClickListener(v -> {
            chosenDay = day;
            closeList();
            render();
        });
        return b;
    }

    private LinearLayout.LayoutParams rowParams() {
        LinearLayout.LayoutParams lp = full(40);
        lp.topMargin = dp(5);
        return lp;
    }

    private void closeList() {
        if (list == null) return;
        root.removeView(list);
        list = null;
        column.setVisibility(View.VISIBLE);
    }

    private static void oneLine(TextView t) {
        t.setMaxLines(1);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
    }

    /** El móvil no está: se dice claro, con una salida discreta. */
    private void renderNoPhone(boolean canStart) {
        android.widget.ImageView icon = new android.widget.ImageView(this);
        icon.setImageResource(R.drawable.ic_no_phone);
        icon.setColorFilter(store.second());
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(dp(34), dp(34));
        ip.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(icon, ip);
        space(4);
        column.addView(text("Conecta tu móvil", 15, TEXT, true));
        space(3);
        column.addView(text("Acércalo y activa el Bluetooth. Esta pantalla cambia sola.", 11, DIM, false));
        if (!canStart) return;
        space(9);
        TextView go = button("Empezar sin móvil", store.card(), TEXT, 38);
        go.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(12));
        go.setOnClickListener(v -> { noPhone = true; render(); });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(144), dp(38));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(go, lp);
    }

    /** Con el móvil, pero aún no ha mandado la rutina. */
    private void renderNoMenu() {
        column.addView(text("IRON LOG", 14, accent(), true));
        space(8);
        column.addView(text("Abre Iron Log en el móvil y tus entrenos aparecerán aquí.", 14, TEXT, false));
    }

    private void renderFinished() {
        column.setGravity(Gravity.CENTER);
        column.addView(text("✓", 30, accent(), true));
        column.addView(text("Entreno completo", 16, TEXT, true));
        space(8);
        TextView end = button("Terminar", accent(), store.onAccent(), 46);
        end.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
            store.finishSession(false);
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(140), dp(46));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(end, lp);
        space(6);
        column.addView(text("Se guarda en el móvil; el diario, allí.", 11, dim(), false));
    }

    /** Menú de salir (deslizar a la derecha): guardar, descartar o seguir. */
    private void renderExit(int left) {
        column.setGravity(Gravity.CENTER);
        int done = store.doneCount();
        if (discarding) {
            column.addView(text("¿Descartar el entreno?", 15, TEXT, true));
            space(4);
            column.addView(text(done == 1 ? "Se pierde la serie hecha." : "Se pierden las " + done + " series hechas.", 12, dim(), false));
            space(9);
            column.addView(exitButton("Descartar", RED, TEXT, v -> leave(true)), exitParams());
            space(6);
            column.addView(exitButton("Volver", card(), TEXT, v -> { discarding = false; render(); }), exitParams());
            return;
        }
        if (done == 0) {
            column.addView(text("Sin series hechas", 14, TEXT, true));
            space(9);
            column.addView(exitButton("Salir sin guardar", accent(), store.onAccent(), v -> leave(true)), exitParams());
        } else {
            column.addView(text(left == 0 ? "Entreno completo" : done + (done == 1 ? " serie hecha" : " series hechas"), 14, TEXT, true));
            if (left > 0) column.addView(text(left == 1 ? "Queda 1" : "Quedan " + left, 11, dim(), false));
            space(7);
            column.addView(exitButton("Guardar y terminar", accent(), store.onAccent(), v -> leave(false)), exitParams());
            space(5);
            column.addView(exitButton("Descartar", card(), 0xFFFF8A80, v -> { discarding = true; render(); }), exitParams());
        }
        space(5);
        column.addView(exitButton("Seguir", card(), TEXT, v -> closeExit()), exitParams());
    }

    private void leave(boolean discard) {
        root.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
        exitMenu = false;
        discarding = false;
        store.finishSession(discard);
    }

    private TextView exitButton(String s, int bg, int fg, View.OnClickListener l) {
        TextView b = button(s, bg, fg, 40);
        b.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(14));
        b.setOnClickListener(l);
        return b;
    }

    private LinearLayout.LayoutParams exitParams() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(156), dp(40));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        return lp;
    }

    private void renderFinishing() {
        column.setGravity(Gravity.CENTER);
        column.addView(text("✓", 30, accent(), true));
        column.addView(text(store.isDiscarding() ? "Descartando en el móvil…" : "Guardando en el móvil…", 15, TEXT, true));
        space(6);
        if (!store.isDiscarding()) column.addView(text("El diario, en el móvil cuando puedas.", 11, dim(), false));
        space(4);
        column.addView(text("Si no termina, abre Iron Log en el móvil.", 10, dim(), false));
    }

    private void renderWarmup(JSONObject step, org.json.JSONArray sets) {
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        column.setPadding(dp(24), dp(10), dp(24), dp(8));
        TextView name = text(step.optString("name"), 13, TEXT, true);
        name.setMaxLines(1);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        name.setPadding(dp(8), 0, dp(8), 0);
        heading(text("Aproximación", 12, GREEN, true), name);
        boolean many = sets.length() > 2;
        space(many ? 5 : 8);
        for (int i = 0; i < sets.length(); i++) {
            JSONObject s = sets.optJSONObject(i);
            if (s == null) continue;
            String w = s.optString("kg");
            android.text.SpannableString line = new android.text.SpannableString(w + "  × " + s.optString("reps"));
            line.setSpan(new android.text.style.ForegroundColorSpan(dim()), w.length(), line.length(), 0);
            TextView t = text("", many ? 18 : 21, TEXT, true);
            t.setText(line);
            t.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
            column.addView(t);
        }
        space(many ? 7 : 10);
        TextView done = button("✓  Hecha", accent(), store.onAccent(), 46);
        done.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
            flashWarmupDone();
            store.completeWarmup(step);
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(150), dp(46));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(done, lp);
        if (!kg.isEmpty() && !reps.isEmpty()) {
            space(4);
            column.addView(text("Luego: " + fmtKg(kg) + " kg × " + reps, 10, dim(), false));
        }
    }

    /** Check verde que aparece, se queda un momento, se desvanece y deja paso a la serie. */
    private void flashWarmupDone() {
        warmupFlash = true;
        column.removeAllViews();
        column.setGravity(Gravity.CENTER);
        TextView check = text("✓", 32, 0xFF06210F, true);
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(GREEN);
        check.setBackground(d);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(64), dp(64));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(check, lp);
        space(8);
        column.addView(text("Aproximación hecha", 15, GREEN, true));
        check.setScaleX(0.6f);
        check.setScaleY(0.6f);
        check.animate().scaleX(1f).scaleY(1f).setDuration(200);
        column.animate().alpha(0f).setStartDelay(WARMUP_FLASH_MS - 300).setDuration(300);
        handler.postDelayed(endFlash, WARMUP_FLASH_MS);
    }

    private final Runnable endFlash = () -> {
        warmupFlash = false;
        resetColumn();
        render();
    };

    private void resetColumn() {
        column.animate().cancel();
        column.setAlpha(1f);
        column.setTranslationX(0);
    }

    // Esfuerzos: clave, nombre, reps que quedan y el color que llevan en el móvil.
    private static final String[][] EFFORTS = {
        { "easy", "Fácil", "+3", "#4ADE80" },
        { "good", "Regular", "2", "#60A5FA" },
        { "hard", "Justo", "1 o 0", "#FBBF24" },
        { "fail", "Fallo", "no salió", "#EF4444" },
    };
    private static final int ON_EFFORT = 0xFF0A0A0A;

    /** El esfuerzo que sale puesto en esa serie (src/domain/effort.js), o null: descarga o móvil sin actualizar. */
    private static String[] picked(JSONObject step) {
        for (String[] e : EFFORTS) if (e[0].equals(step.optString("pick"))) return e;
        return null;
    }

    private static String effortText(String[] e) { return e[1] + " · " + e[2]; }

    /** Un segundo toque sin querer tras apuntar la serie: el botón de la pantalla nueva cae en el mismo sitio. */
    private boolean doubleTap() { return android.os.SystemClock.uptimeMillis() - setAt < 600; }

    private void renderSet(JSONObject step) {
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        column.setPadding(dp(30), dp(10), dp(30), dp(8));
        TextView name = text(step.optString("name"), 13, TEXT, true);
        name.setMaxLines(2);
        name.setPadding(dp(8), 0, dp(8), 0);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        String label = step.optString("label");
        String meta = step.optString("setText");
        if (!label.isEmpty() && !label.matches("\\d+")) meta = meta + " · " + label;
        heading(name, text(meta, 12, secondText(), true));
        space(4);

        // Peso × reps en grande: un toque para cambiarlos.
        String shown = (kg.isEmpty() ? "–" : fmtKg(kg)) + " kg × " + (reps.isEmpty() ? "–" : reps);
        TextView big = text(shown, 25, TEXT, true);
        big.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        big.setOnClickListener(v -> { editing = true; editField = 0; render(); });
        column.addView(big);
        String info = step.optString("info");
        String[] pick = picked(step);
        // Con el esfuerzo debajo, el objetivo no se repite si es lo que ya sale en grande.
        if (pick == null || !(info.isEmpty() || info.equals("Objetivo: " + shown))) {
            TextView hint = text(info.isEmpty() ? "toca para cambiar" : info, 10, dim(), false);
            hint.setOnClickListener(v -> { editing = true; editField = 0; render(); });
            column.addView(hint);
        }
        if (pick != null) {
            int color = Color.parseColor(pick[3]);
            TextView effort = button(effortText(pick) + "  ▾", art != null && art.has() ? card() : (color & 0xFFFFFF) | 0x33000000, color, 32);
            effort.setOnClickListener(v -> { askingEffort = true; render(); });
            LinearLayout.LayoutParams ep = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(32));
            effort.setPadding(dp(14), 0, dp(14), 0);
            ep.gravity = Gravity.CENTER_HORIZONTAL;
            ep.topMargin = dp(2);
            column.addView(effort, ep);
        }
        space(pick == null ? 8 : 7);

        boolean ready = !kg.isEmpty() && !reps.isEmpty();
        TextView done = button(ready ? "✓  Hecha" : "Pon peso y reps", ready ? accent() : card(), ready ? store.onAccent() : dim(), 48);
        done.setOnClickListener(v -> {
            if (doubleTap()) return;
            if (kg.isEmpty() || reps.isEmpty()) {
                editing = true;
                render();
                return;
            }
            v.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
            if (pick != null) {
                finishSet(step, pick[0]);
            } else if (step.optBoolean("effort", false)) {
                askingEffort = true;
                render();
            } else {
                finishSet(step, null);
            }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(150), dp(48));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(done, lp);
        space(4);
        // En la primera serie se recuerda cómo se sale.
        column.addView(text(store.doneCount() == 0 ? "Para salir, desliza →" : store.doneCount() + "/" + store.totalCount() + " series", 10, dim(), false));
    }

    /** Cambiar peso y reps: − / + o girando el bisel (cambia el campo marcado). */
    private void renderEdit(JSONObject step) {
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        column.setPadding(dp(18), dp(10), dp(18), dp(10));
        TextView name = text(step.optString("name"), 12, dim(), false);
        name.setMaxLines(1);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        column.addView(name);
        space(4);
        column.addView(stepper(fmtKg(kg), "kg", editField == 0, () -> { editField = 0; render(); }, v -> changeKg(step, v)));
        space(4);
        column.addView(stepper(reps, "reps", editField == 1, () -> { editField = 1; render(); }, v -> changeReps(v)));
        space(8);
        TextView ok = button("OK", accent(), store.onAccent(), 44);
        ok.setOnClickListener(v -> { editing = false; render(); });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(110), dp(44));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(ok, lp);
    }

    private void changeKg(JSONObject step, int sign) {
        double kgStep = step.optDouble("kgStep", 2.5);
        kg = fmtNum(moveKg(parse(kg), sign, kgStep));
        render();
    }

    /** De 1 en 1 cae en kilos enteros (de 81,3 a 82 o a 81), como kgMover en el móvil. */
    static double moveKg(double cur, int sign, double step) {
        double from = step != 1 ? cur : sign > 0 ? Math.floor(cur) : Math.ceil(cur);
        return Math.max(0, Math.round((from + sign * step) * 100) / 100.0);
    }

    private void changeReps(int sign) {
        int cur = (int) parse(reps);
        reps = String.valueOf(Math.max(1, cur + sign));
        render();
    }

    // Bisel o corona: en la pantalla de cambiar, sube o baja el campo marcado.
    private float rotaryAcc = 0;

    @Override
    public boolean onGenericMotionEvent(android.view.MotionEvent ev) {
        if (list != null && ev.getAction() == android.view.MotionEvent.ACTION_SCROLL
                && ev.isFromSource(android.view.InputDevice.SOURCE_ROTARY_ENCODER)) {
            list.smoothScrollBy(0, Math.round(-ev.getAxisValue(android.view.MotionEvent.AXIS_SCROLL) * dp(48)));
            return true;
        }
        if (editing && ev.getAction() == android.view.MotionEvent.ACTION_SCROLL
                && ev.isFromSource(android.view.InputDevice.SOURCE_ROTARY_ENCODER)) {
            List<JSONObject> steps = store.steps();
            if (steps.isEmpty()) return false;
            rotaryAcc += -ev.getAxisValue(android.view.MotionEvent.AXIS_SCROLL);
            float detent = 0.9f;
            int clicks = 0;
            while (rotaryAcc >= detent) { clicks++; rotaryAcc -= detent; }
            while (rotaryAcc <= -detent) { clicks--; rotaryAcc += detent; }
            if (clicks != 0) {
                root.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                int sign = clicks > 0 ? 1 : -1;
                for (int i = 0; i < Math.abs(clicks); i++) {
                    if (editField == 0) changeKg(steps.get(0), sign);
                    else changeReps(sign);
                }
            }
            return true;
        }
        return super.onGenericMotionEvent(ev);
    }

    private void renderEffort(JSONObject step) {
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        column.setPadding(dp(18), dp(10), dp(18), dp(6));
        List<String> aim = new ArrayList<>();
        for (String[] l : EFFORTS) if (SetAction.isAim(step, l[0])) aim.add(l[1]);
        heading(text("¿Cómo ha ido?", 14, TEXT, true),
            text(aim.isEmpty() ? fmtKg(kg) + " kg × " + reps : "Toca " + String.join(" o ", aim), 11, dim(), false));
        space(6);
        for (int r = 0; r < 2; r++) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            for (int c = 0; c < 2; c++) {
                String[] l = EFFORTS[r * 2 + c];
                android.text.SpannableString s = new android.text.SpannableString(l[1] + "\n" + l[2]);
                s.setSpan(new android.text.style.RelativeSizeSpan(0.8f), l[1].length(), s.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                TextView b = button("", Color.parseColor(l[3]), ON_EFFORT, 46);
                b.setText(s);
                b.setLineSpacing(0, 0.92f);
                if (aim.contains(l[1])) ((GradientDrawable) b.getBackground()).setStroke(dp(2), TEXT);
                b.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(13));
                b.setOnClickListener(v -> {
                    v.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
                    finishSet(step, l[0]);
                });
                LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(0, dp(46), 1);
                cp.setMargins(dp(3), 0, dp(3), 0);
                row.addView(b, cp);
            }
            LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46));
            int side = r == 0 ? dp(4) : dp(14); // la fila de abajo, más estrecha (pantalla redonda)
            rp.setMargins(side, 0, side, dp(6));
            column.addView(row, rp);
        }
        TextView back = text("← Volver", 12, dim(), false);
        back.setPadding(0, dp(2), 0, dp(6));
        back.setOnClickListener(v -> { askingEffort = false; render(); });
        column.addView(back);
    }

    private void finishSet(JSONObject step, String effort) {
        askingEffort = false;
        editing = false;
        stepKey = null;
        setAt = android.os.SystemClock.uptimeMillis();
        store.completeSet(step, kg, reps, effort);
        // Store avisa y se vuelve a pintar (descanso o siguiente serie).
    }

    private void renderRest(JSONObject rest) {
        showingRest = true;
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        column.setPadding(dp(12), dp(8), dp(12), dp(8));

        // −30 · cuenta atrás · +30
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);
        TextView minus = button("−30", card(), TEXT, 40);
        TextView plus = button("+30", card(), TEXT, 40);
        minus.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(12));
        plus.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(12));
        minus.setOnClickListener(v -> store.restAction("sub30"));
        plus.setOnClickListener(v -> store.restAction("add30"));
        ring = new RingView(this);
        long left = rest.optLong("endAt") - System.currentTimeMillis();
        ring.set(left, rest.optLong("total", 1));
        row.addView(minus, new LinearLayout.LayoutParams(dp(38), dp(38)));
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(dp(98), dp(98));
        rp.setMargins(dp(4), 0, dp(4), 0);
        row.addView(ring, rp);
        row.addView(plus, new LinearLayout.LayoutParams(dp(38), dp(38)));
        column.addView(row, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(98)));
        space(4);

        String ex = rest.optString("exercise");
        if (showSong()) {
            ex = "";
            heading(null, null);
        }
        if (!ex.isEmpty()) {
            TextView n = text(ex, 12, TEXT, true);
            n.setMaxLines(1);
            n.setEllipsize(android.text.TextUtils.TruncateAt.END);
            n.setPadding(dp(16), 0, dp(16), 0);
            column.addView(n);
        }
        String set = rest.optString("setText");
        String last = rest.optString("lastText").replace("Objetivo: ", "");
        // Aproximación de lo siguiente: en su línea y en verde, para hacerla mientras descansa.
        String warm = last.startsWith("Aproxima") ? last : "";
        if (!warm.isEmpty()) last = "";
        if (showSong()) { set = ""; last = ""; warm = ""; }
        String line = set + (set.isEmpty() || last.isEmpty() ? "" : " · ") + last;
        if (!line.isEmpty()) {
            TextView l = text(line, 10, dim(), false);
            l.setMaxLines(2);
            l.setEllipsize(android.text.TextUtils.TruncateAt.END);
            l.setPadding(dp(20), 0, dp(20), 0);
            column.addView(l);
        }
        // El esfuerzo de la serie que viene, si es la que se anuncia (no una copia de antes).
        JSONObject next = store.steps().isEmpty() ? null : store.steps().get(0);
        String[] pick = next == null || !set.endsWith(next.optString("setText")) ? null : picked(next);
        if (pick != null && !set.isEmpty()) {
            android.text.SpannableString s = new android.text.SpannableString("Toca " + effortText(pick));
            s.setSpan(new android.text.style.ForegroundColorSpan(Color.parseColor(pick[3])), 5, s.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            TextView e = text("", 11, TEXT, true);
            e.setText(s);
            column.addView(e);
        }
        if (!warm.isEmpty()) {
            TextView w = text(warm, 10, GREEN, true);
            w.setMaxLines(2);
            w.setPadding(dp(14), 0, dp(14), 0);
            column.addView(w);
        }
        space(6);
        TextView skip = button("Saltar", accent(), store.onAccent(), 36);
        skip.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(13));
        skip.setOnClickListener(v -> { if (!doubleTap()) store.restAction("skip"); });
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(dp(100), dp(36));
        sp.gravity = Gravity.CENTER_HORIZONTAL;
        column.addView(skip, sp);
    }

    // ─── Piezas ─────────────────────────────────────────────────────────

    private interface Delta { void apply(int sign); }

    private View stepper(String value, String unit, boolean selected, Runnable onSelect, Delta onDelta) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView minus = button("−", card(), TEXT, 44);
        TextView plus = button("+", card(), TEXT, 44);
        minus.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(22));
        plus.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(22));
        minus.setOnClickListener(v -> { v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); onDelta.apply(-1); });
        plus.setOnClickListener(v -> { v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); onDelta.apply(1); });

        LinearLayout mid = new LinearLayout(this);
        mid.setOrientation(LinearLayout.VERTICAL);
        mid.setGravity(Gravity.CENTER);
        TextView val = text(value.isEmpty() ? "–" : value, 24, selected ? store.second() : TEXT, true);
        val.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        mid.addView(val);
        mid.addView(text(unit, 10, dim(), false));
        mid.setOnClickListener(v -> onSelect.run());

        row.addView(minus, new LinearLayout.LayoutParams(dp(44), dp(44)));
        row.addView(mid, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        row.addView(plus, new LinearLayout.LayoutParams(dp(44), dp(44)));
        return row;
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, px(sp));
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return t;
    }

    private TextView button(String s, int bg, int fg, int heightDp) {
        TextView b = text(s, 15, fg, true);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(heightDp) / 2f);
        b.setBackground(d);
        b.setClickable(true);
        b.setFocusable(true);
        return b;
    }

    private LinearLayout.LayoutParams full(int heightDp) {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(heightDp));
    }

    private void space(int heightDp) {
        View v = new View(this);
        column.addView(v, new LinearLayout.LayoutParams(1, dp(heightDp)));
    }

    /** Tamaño de letra en píxeles, a escala de la pantalla. */
    private float px(float sp) {
        return sp * getResources().getDisplayMetrics().density * k;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density * k);
    }

    private static double parse(String s) {
        if (s == null || s.isEmpty()) return 0;
        try { return Double.parseDouble(s.replace(',', '.')); } catch (NumberFormatException e) { return 0; }
    }

    /** 22.5 → "22.5", 100.0 → "100" (como lo guarda la app del móvil). */
    private static String fmtNum(double v) {
        if (v == Math.rint(v)) return String.valueOf((long) v);
        return String.format(Locale.ROOT, "%s", Math.round(v * 100) / 100.0);
    }

    private static String fmtKg(String s) {
        return s == null ? "" : s.replace('.', ',');
    }
}
