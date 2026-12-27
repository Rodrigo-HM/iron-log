package com.rodrigohm.ironlog;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.SoundPool;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.rodrigohm.ironlog.shared.SetAction;

import org.json.JSONObject;

/**
 * Cronómetro de descanso nativo.
 *
 * Servicio en primer plano: Android no lo congela con la pantalla bloqueada.
 * - Notificación fija, visible en la pantalla de bloqueo, con diseño propio:
 *   cuenta atrás grande (naranja en los últimos 10 s), la serie que toca,
 *   lo de la última vez, barra que se vacía y botones "−30 s", "+30 s" y
 *   "Saltar". El reloj y los móviles que no muestran diseños propios ven la
 *   versión estándar (título y texto).
 * - Pitidos en los instantes indicados (por defecto a falta de 2 y 1 s y al
 *   final), por el canal multimedia (se oyen en los cascos, con el volumen de
 *   la música) y pidiendo foco de audio "transitorio con atenuación": Spotify
 *   baja el volumen, no se para. Suenan dos archivos incluidos en la app
 *   (res/raw); si fallan, se usa el generador de tonos del sistema.
 * - Al terminar: vibración, y la MISMA notificación pasa a la serie que toca,
 *   con el esfuerzo para apuntarla de un toque (NextSet). Se queda fija hasta
 *   guardar el entreno. Las notificaciones son solo del móvil (setLocalOnly):
 *   el reloj tiene su propia app y no recibe copias.
 */
public class RestTimerService extends Service {

    static final String ACTION_START = "com.rodrigohm.ironlog.REST_START";
    static final String ACTION_ADD_30 = "com.rodrigohm.ironlog.REST_ADD_30";
    static final String ACTION_SUB_30 = "com.rodrigohm.ironlog.REST_SUB_30";
    static final String ACTION_SKIP = "com.rodrigohm.ironlog.REST_SKIP";
    static final String ACTION_CANCEL_SILENT = "com.rodrigohm.ironlog.REST_CANCEL";
    /** Entreno con reloj: extra "active". Ver goIdle(). */
    static final String ACTION_SESSION = "com.rodrigohm.ironlog.REST_SESSION";
    static final String EXTRA_ACTIVE = "active";
    /** Cambia lo que toca después sin tocar la cuenta atrás (WatchBrain). */
    static final String ACTION_TEXT = "com.rodrigohm.ironlog.REST_TEXT";

    /** Lo que toca ha cambiado (NextSet): se repinta la notificación si no hay descanso. */
    static final String ACTION_REFRESH = "com.rodrigohm.ironlog.REST_REFRESH";
    /** Botones de la serie que toca: apuntarla o cambiar las reps. */
    static final String ACTION_SET = "com.rodrigohm.ironlog.SET_DONE";
    static final String ACTION_REPS = "com.rodrigohm.ironlog.SET_REPS";
    static final String EXTRA_KEY = "key";
    static final String EXTRA_REPS = "reps";
    static final String EXTRA_EFFORT = "effort";
    private static final long DOUBLE_TAP_MS = 1500;

    static final String EXTRA_END_AT = "endAt";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_BODY = "body";
    static final String EXTRA_OFFSETS = "offsets";
    static final String EXTRA_EXERCISE = "exercise";
    static final String EXTRA_SET_TEXT = "setText";
    static final String EXTRA_LAST_TEXT = "lastText";
    private static final long WARN_MS = 10_000;

    // Canal nuevo con importancia normal (silencioso): el antiguo, de
    // importancia baja, no salía en la pantalla de bloqueo de MIUI.
    private static final String CHANNEL_RUNNING = "rest_timer_live";
    private static final String CHANNEL_RUNNING_OLD = "rest_timer_running";
    // Canal y aviso antiguos de "Descanso terminado" (antes era una segunda
    // notificación): se borran al arrancar.
    private static final String CHANNEL_DONE_OLD = "rest_timer_done";
    private static final int NOTIF_RUNNING = 4101;
    private static final int NOTIF_DONE_OLD = 4102;
    private static final long DONE_VISIBLE_MS = 60_000;
    private static final int ORANGE = 0xFFFF4500;

    /** Color elegido en Ajustes (src/domain/themes.js); naranja si no se ha elegido. */
    static int accent(Context ctx) { return ctx.getSharedPreferences("rest_timer", MODE_PRIVATE).getInt("accent", ORANGE); }

    static void setAccent(Context ctx, String color) {
        int c = ORANGE;
        try { c = 0xFF000000 | android.graphics.Color.parseColor(color); } catch (RuntimeException ignored) {}
        ctx.getSharedPreferences("rest_timer", MODE_PRIVATE).edit().putInt("accent", c).apply();
    }

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private ToneGenerator toneGenerator;
    private SoundPool soundPool;
    private int beepId = 0;
    private int beepLastId = 0;
    private final java.util.Set<Integer> loadedSounds = new java.util.HashSet<>();

    // Canal multimedia: suena con el volumen de la música y por los cascos.
    private static final AudioAttributes BEEP_ATTRS = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();

    private long endAt = 0;
    private String title = "Descanso";
    private String body = "";
    private long[] offsets = new long[] { -2000, -1000, 0 };
    private String exercise = "";
    private String setText = "";
    private String lastText = "";
    private long totalMs = 1;
    /** Reps cambiadas en la notificación, y de qué serie. */
    private String repsKey = "";
    private String reps = "";
    private long setAt = -DOUBLE_TAP_MS; // última serie apuntada aquí
    /** En un entreno: el último descanso ha terminado (hasta el siguiente). */
    private boolean showingDone = false;

    /** El servicio está en marcha (en primer plano). */
    static volatile boolean running = false;
    /**
     * Entreno en curso: entre descansos el servicio no se para, se queda en
     * primer plano con la serie que toca. Así se puede apuntar desde la
     * notificación, y cuando se marca en el reloj con el móvil bloqueado
     * Android deja arrancar el siguiente descanso aquí.
     */
    private static volatile boolean watchSession = false;

    /** Empieza o acaba un entreno (watchSession). Lo que reciba el servicio va en orden. */
    static void session(Context ctx, boolean active) {
        Intent i = new Intent(ctx, RestTimerService.class).setAction(ACTION_SESSION).putExtra(EXTRA_ACTIVE, active);
        try {
            ctx.startService(i);
        } catch (Exception e) {
            if (!active) return; // Android no deja: no hay cronómetro en marcha que parar
            try { ContextCompat.startForegroundService(ctx, i); } catch (Exception ignored) {}
        }
    }

    static void refresh(Context ctx) {
        if (!running) return;
        try {
            ctx.startService(new Intent(ctx, RestTimerService.class).setAction(ACTION_REFRESH));
        } catch (Exception ignored) {}
    }

    /** Quita el descanso en curso. */
    static void cancel(Context ctx) {
        try {
            ctx.startService(new Intent(ctx, RestTimerService.class).setAction(ACTION_CANCEL_SILENT));
        } catch (Exception ignored) {
            // Si el servicio no está en marcha no hay nada que cancelar.
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        createChannels();
        loadSounds();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_START.equals(action)) {
            endAt = intent.getLongExtra(EXTRA_END_AT, System.currentTimeMillis());
            title = valueOr(intent.getStringExtra(EXTRA_TITLE), "Descanso");
            body = valueOr(intent.getStringExtra(EXTRA_BODY), "");
            long[] o = intent.getLongArrayExtra(EXTRA_OFFSETS);
            if (o != null && o.length > 0) offsets = o;
            exercise = valueOr(intent.getStringExtra(EXTRA_EXERCISE), "");
            setText = valueOr(intent.getStringExtra(EXTRA_SET_TEXT), "");
            lastText = valueOr(intent.getStringExtra(EXTRA_LAST_TEXT), "");
            totalMs = Math.max(1, endAt - System.currentTimeMillis());
            showingDone = false;
            if (!goForeground()) {
                // Android no deja ponerlo en primer plano desde segundo plano
                // (orden del reloj con la app cerrada): el reloj lleva su descanso.
                stopTimer();
                return START_NOT_STICKY;
            }
            schedule();
            publishRest("start");
        } else if (ACTION_ADD_30.equals(action)) {
            if (endAt > 0) {
                endAt += 30_000;
                totalMs = Math.max(totalMs, endAt - System.currentTimeMillis());
                goForeground();
                schedule();
                publishRest("changed");
                RestTimerPlugin.emit("changed", endAt);
            }
        } else if (ACTION_SUB_30.equals(action)) {
            if (endAt > 0) {
                long now = System.currentTimeMillis();
                endAt = Math.max(now + 1_000, endAt - 30_000);
                goForeground();
                schedule();
                publishRest("changed");
                RestTimerPlugin.emit("changed", endAt);
            }
        } else if (ACTION_SKIP.equals(action)) {
            boolean wasResting = endAt > 0;
            stopOrIdle();
            if (wasResting) publishRest("skip");
            RestTimerPlugin.emit("cancelled", null);
        } else if (ACTION_CANCEL_SILENT.equals(action)) {
            boolean wasResting = endAt > 0;
            stopOrIdle();
            if (wasResting) publishRest("cancel");
        } else if (ACTION_TEXT.equals(action)) {
            String text = valueOr(intent.getStringExtra(EXTRA_LAST_TEXT), "");
            if (endAt > 0 && exercise.equals(intent.getStringExtra(EXTRA_EXERCISE)) && !text.equals(lastText)) {
                if (!lastText.isEmpty()) body = body.replace(lastText, text);
                lastText = text;
                refreshNotification();
                publishRest("changed");
            }
        } else if (ACTION_REFRESH.equals(action) && running) {
            // Solo se repinta: si acaba de terminar un descanso, aún suena el pitido.
            if (watchSession && endAt <= 0) repaint();
        } else if (ACTION_REPS.equals(action) && running) {
            repsKey = valueOr(intent.getStringExtra(EXTRA_KEY), "");
            reps = valueOr(intent.getStringExtra(EXTRA_REPS), "");
            if (watchSession && endAt <= 0) repaint();
        } else if (ACTION_SET.equals(action) && running) {
            long now = SystemClock.elapsedRealtime();
            // Descansando no hay botones: es un toque que llega tarde.
            if (watchSession && endAt <= 0 && now - setAt > DOUBLE_TAP_MS) {
                JSONObject a = NextSet.action(this, intent.getStringExtra(EXTRA_KEY), intent.getStringExtra(EXTRA_REPS), intent.getStringExtra(EXTRA_EFFORT));
                if (a != null) {
                    setAt = now;
                    WearListenerService.setDone(this, a);
                }
            }
        } else if (ACTION_SESSION.equals(action)) {
            watchSession = intent.getBooleanExtra(EXTRA_ACTIVE, false);
            if (endAt <= 0) {
                if (watchSession) idle(showingDone);
                else stopOrIdle();
            } else goForeground(); // ya en primer plano: solo se repite el aviso
        } else {
            // Reinicio del sistema sin datos: no hay cronómetro que mantener.
            stopTimer();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacksAndMessages(null);
        releaseAudio();
        releaseWakeLock();
        if (soundPool != null) {
            soundPool.release();
            soundPool = null;
        }
        super.onDestroy();
    }

    // ─── Programación ───────────────────────────────────────────────────

    private void schedule() {
        handler.removeCallbacksAndMessages(null);
        long now = System.currentTimeMillis();
        acquireWakeLock(Math.max(0, endAt - now) + 10_000);
        for (int i = 0; i < offsets.length; i++) {
            final boolean last = offsets[i] >= 0;
            long at = endAt + offsets[i];
            long delay = at - now;
            if (delay < -500) continue;
            handler.postDelayed(() -> beep(last), Math.max(0, delay));
        }
        handler.postDelayed(this::finish, Math.max(0, endAt - now));
        // Número en naranja en los últimos 10 s.
        long warnDelay = endAt - WARN_MS - now;
        if (warnDelay > 0) handler.postDelayed(this::refreshNotification, warnDelay);
        // La barra se vacía: se actualiza cada segundo (solo durante el descanso).
        handler.postDelayed(progressTick, 1000);
    }

    private final Runnable progressTick = new Runnable() {
        @Override
        public void run() {
            if (endAt <= 0) return;
            refreshNotification();
            if (endAt - System.currentTimeMillis() > 1000) handler.postDelayed(this, 1000);
        }
    };

    private void refreshNotification() {
        if (endAt <= 0) return;
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.notify(NOTIF_RUNNING, buildRunningNotification());
        } catch (SecurityException ignored) {}
    }

    private void finish() {
        handler.removeCallbacksAndMessages(null);
        vibrate();
        RestTimerPlugin.emit("finished", endAt);
        endAt = 0;
        publishRest("finished");
        // La cuenta atrás se convierte en "Descanso terminado" (misma notificación).
        try {
            getSystemService(NotificationManager.class).notify(NOTIF_RUNNING, watchSession ? idleNotification(true) : buildDoneNotification());
        } catch (SecurityException ignored) {
            // Sin permiso de notificaciones: quedan los pitidos y la vibración.
        }
        // Deja sonar el último pitido antes de soltar el foco de audio.
        showingDone = true;
        handler.postDelayed(() -> {
            if (watchSession) idle(true);
            else stopKeepingDone();
        }, 900);
    }

    /** Sin descanso: se para, o se queda esperando si hay un entreno en curso. */
    private void stopOrIdle() {
        if (!watchSession) {
            stopTimer();
            return;
        }
        showingDone = false;
        idle(false);
    }

    /** En un entreno, entre descansos: el servicio sigue en primer plano con la serie que toca. */
    private void idle(boolean afterRest) {
        handler.removeCallbacksAndMessages(null);
        endAt = 0;
        releaseAudio();
        releaseWakeLock();
        Notification n = idleNotification(afterRest);
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            : 0;
        try {
            ServiceCompat.startForeground(this, NOTIF_RUNNING, n, type);
            running = true;
        } catch (Exception e) {
            stopTimer();
        }
    }

    /**
     * Sin reloj, al terminar: el servicio se para pero la notificación se queda
     * (ya convertida en "Descanso terminado"), se puede quitar y se va sola.
     */
    private void stopKeepingDone() {
        handler.removeCallbacksAndMessages(null);
        endAt = 0;
        releaseAudio();
        releaseWakeLock();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
        // Ya separada del servicio: se vuelve a publicar para que deje de ser fija.
        try {
            getSystemService(NotificationManager.class).notify(NOTIF_RUNNING, buildDoneNotification());
        } catch (SecurityException ignored) {}
        running = false;
        stopSelf();
    }

    /** El reloj ve el mismo descanso (empieza, cambia, termina o se salta). */
    private void publishRest(String reason) {
        if (!watchSession) return;
        WearRest.publish(this, endAt, totalMs, reason, exercise, setText, lastText);
    }

    private void stopTimer() {
        handler.removeCallbacksAndMessages(null);
        endAt = 0;
        releaseAudio();
        releaseWakeLock();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        // También el "Descanso terminado" que se quedó al parar sin reloj.
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTIF_RUNNING);
        running = false;
        stopSelf();
    }

    // ─── Sonido y vibración ─────────────────────────────────────────────

    private void loadSounds() {
        try {
            soundPool = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(BEEP_ATTRS).build();
            soundPool.setOnLoadCompleteListener((pool, sampleId, status) -> {
                if (status == 0) loadedSounds.add(sampleId);
            });
            beepId = soundPool.load(this, R.raw.rest_beep, 1);
            beepLastId = soundPool.load(this, R.raw.rest_beep_last, 1);
        } catch (Exception e) {
            soundPool = null;
        }
    }

    private void beep(boolean last) {
        requestFocus();
        int id = last ? beepLastId : beepId;
        if (soundPool != null && loadedSounds.contains(id)) {
            int stream = soundPool.play(id, 1f, 1f, 1, 0, 1f);
            if (stream != 0) return;
        }
        // Respaldo: generador de tonos del sistema por el canal de música.
        try {
            if (toneGenerator == null) toneGenerator = new ToneGenerator(AudioManager.STREAM_MUSIC, ToneGenerator.MAX_VOLUME);
            toneGenerator.startTone(last ? ToneGenerator.TONE_PROP_BEEP2 : ToneGenerator.TONE_PROP_BEEP, last ? 400 : 200);
        } catch (Exception ignored) {
            // Sin sonido: queda la vibración y el aviso.
        }
    }

    private void requestFocus() {
        if (audioManager == null || focusRequest != null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(BEEP_ATTRS)
                .setOnAudioFocusChangeListener(change -> {})
                .build();
            audioManager.requestAudioFocus(focusRequest);
        }
    }

    private void releaseAudio() {
        if (audioManager != null && focusRequest != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioManager.abandonAudioFocusRequest(focusRequest);
        }
        focusRequest = null;
        if (toneGenerator != null) {
            toneGenerator.release();
            toneGenerator = null;
        }
    }

    private void vibrate() {
        long[] pattern = new long[] { 0, 250, 120, 250, 120, 400 };
        try {
            Vibrator v;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                v = vm.getDefaultVibrator();
            } else {
                v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v != null) v.vibrate(VibrationEffect.createWaveform(pattern, -1));
        } catch (Exception ignored) {}
    }

    // ─── Notificaciones ─────────────────────────────────────────────────

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.deleteNotificationChannel(CHANNEL_RUNNING_OLD);
        nm.cancel(NOTIF_DONE_OLD);
        nm.deleteNotificationChannel(CHANNEL_DONE_OLD);
        NotificationChannel running = new NotificationChannel(CHANNEL_RUNNING, "Cronómetro de descanso", NotificationManager.IMPORTANCE_DEFAULT);
        running.setDescription("Cuenta atrás del descanso entre series");
        running.setShowBadge(false);
        running.setSound(null, null);
        running.enableVibration(false);
        running.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(running);
    }

    private PendingIntent openAppIntent() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent serviceIntent(String action, int requestCode) {
        Intent i = new Intent(this, RestTimerService.class);
        i.setAction(action);
        return PendingIntent.getService(this, requestCode, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    RemoteViews restView(int layout, boolean expanded) {
        RemoteViews v = new RemoteViews(getPackageName(), layout);
        long remaining = Math.max(0, endAt - System.currentTimeMillis());
        v.setChronometer(R.id.notif_chrono, SystemClock.elapsedRealtime() + remaining, null, true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            v.setChronometerCountDown(R.id.notif_chrono, true);
        }
        if (remaining <= WARN_MS) v.setTextColor(R.id.notif_chrono, accent(this));
        v.setTextViewText(R.id.notif_exercise, exercise.isEmpty() ? title : exercise);
        v.setTextViewText(R.id.notif_set, setText);
        v.setTextColor(R.id.notif_set, accent(this));
        v.setViewVisibility(R.id.notif_set, setText.isEmpty() ? View.GONE : View.VISIBLE);
        if (expanded) {
            v.setTextViewText(R.id.notif_last, lastText);
            v.setViewVisibility(R.id.notif_last, lastText.isEmpty() ? View.GONE : View.VISIBLE);
            int max = (int) Math.max(1, totalMs / 1000);
            int left = (int) Math.min(max, Math.round(remaining / 1000.0));
            v.setProgressBar(R.id.notif_progress, max, left, false);
            // Antes de Android 12 la barra se queda naranja: no se puede cambiar desde aquí.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                v.setColorStateList(R.id.notif_progress, "setProgressTintList", android.content.res.ColorStateList.valueOf(accent(this)));
            }
        }
        return v;
    }

    private Notification buildRunningNotification() {
        return new NotificationCompat.Builder(this, CHANNEL_RUNNING)
            .setSmallIcon(R.drawable.ic_stat_ironlog)
            .setColor(accent(this))
            .setContentTitle(title)
            .setContentText(body)
            .setSubText(title)
            .setShowWhen(false)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(restView(R.layout.notif_rest_collapsed, false))
            .setCustomBigContentView(restView(R.layout.notif_rest_expanded, true))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setLocalOnly(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openAppIntent())
            .addAction(0, "−30 s", serviceIntent(ACTION_SUB_30, 3))
            .addAction(0, "+30 s", serviceIntent(ACTION_ADD_30, 1))
            .addAction(0, "Saltar", serviceIntent(ACTION_SKIP, 2))
            .build();
    }

    private boolean goForeground() {
        Notification n = buildRunningNotification();
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            : 0;
        try {
            ServiceCompat.startForeground(this, NOTIF_RUNNING, n, type);
        } catch (Exception e) {
            return false;
        }
        running = true;
        return true;
    }

    // ─── La serie que toca ──────────────────────────────────────────────

    private void repaint() {
        try {
            getSystemService(NotificationManager.class).notify(NOTIF_RUNNING, idleNotification(showingDone));
        } catch (SecurityException ignored) {}
    }

    /** Entre descansos: la serie que toca, con los botones para apuntarla. */
    private Notification idleNotification(boolean afterRest) {
        JSONObject step = NextSet.step(this);
        NotificationCompat.Builder b = base().setOngoing(true);
        if (step == null) {
            return b.setContentTitle("Entreno en curso").setContentText(NextSet.ready() ? "No quedan series: ábrela para guardar" : null).build();
        }
        String goal = goal(step);
        if (afterRest) b.setSubText("Descanso terminado");
        return b
            .setContentTitle(step.optString("name"))
            .setContentText(goal.isEmpty() ? step.optString("setText") : step.optString("setText") + " · " + goal)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(setView(step, false))
            .setCustomBigContentView(setView(step, true))
            .build();
    }

    /** Las reps que se van a apuntar: las previstas o las cambiadas aquí. */
    private String repsFor(JSONObject step) {
        return step.optString("key").equals(repsKey) ? reps : step.optString("reps");
    }

    /** "82,5 kg × 10"; vacío si la app aún no sabe el peso o las reps. */
    private String goal(JSONObject step) {
        String kg = step.optString("kg"), r = repsFor(step);
        if (kg.isEmpty() || r.isEmpty()) return "";
        return kg.replace('.', ',') + " kg × " + r;
    }

    private RemoteViews setView(JSONObject step, boolean expanded) {
        RemoteViews v = new RemoteViews(getPackageName(), expanded ? R.layout.notif_set_expanded : R.layout.notif_set_collapsed);
        String goal = goal(step);
        v.setTextViewText(R.id.notif_exercise, step.optString("name"));
        v.setTextViewText(R.id.notif_set, step.optString("setText"));
        v.setTextColor(R.id.notif_set, accent(this));
        v.setTextViewText(R.id.notif_goal, goal);
        if (!expanded) return v;

        boolean known = !goal.isEmpty(), effort = step.optBoolean("effort", true);
        String info = known ? NextSet.text(step) : "Pon el peso en la app";
        if (info.startsWith("Objetivo")) info = ""; // ya está en grande
        v.setTextViewText(R.id.notif_last, info);
        show(v, R.id.notif_last, !info.isEmpty());
        show(v, R.id.notif_goal_row, known);
        show(v, R.id.notif_efforts, known && effort);
        show(v, R.id.notif_done, known && !effort);
        if (!known) return v;

        String key = step.optString("key"), r = repsFor(step);
        int n = 0;
        try { n = Integer.parseInt(r); } catch (NumberFormatException ignored) {}
        v.setOnClickPendingIntent(R.id.notif_less, setIntent(ACTION_REPS, 10, key, String.valueOf(Math.max(1, n - 1)), null));
        v.setOnClickPendingIntent(R.id.notif_more, setIntent(ACTION_REPS, 11, key, String.valueOf(n + 1), null));
        v.setOnClickPendingIntent(R.id.notif_easy, setIntent(ACTION_SET, 12, key, r, "easy"));
        v.setOnClickPendingIntent(R.id.notif_good, setIntent(ACTION_SET, 13, key, r, "good"));
        v.setOnClickPendingIntent(R.id.notif_hard, setIntent(ACTION_SET, 14, key, r, "hard"));
        v.setOnClickPendingIntent(R.id.notif_fail, setIntent(ACTION_SET, 15, key, r, "fail"));
        aim(v, R.id.notif_easy, "easy", "Fácil", step);
        aim(v, R.id.notif_good, "good", "Regular", step);
        aim(v, R.id.notif_hard, "hard", "Justo", step);
        v.setOnClickPendingIntent(R.id.notif_done, setIntent(ACTION_SET, 16, key, r, null));
        return v;
    }

    /** Marca el botón si es el esfuerzo que toca en esta serie ("aim", de src/domain/effort.js). */
    private void aim(RemoteViews v, int id, String effort, String label, JSONObject step) {
        if (!SetAction.isAim(step, effort)) return;
        v.setInt(id, "setBackgroundResource", R.drawable.notif_button_aim);
        v.setTextColor(id, accent(this));
        v.setContentDescription(id, label + ", es lo que toca");
    }

    private static void show(RemoteViews v, int id, boolean on) { v.setViewVisibility(id, on ? View.VISIBLE : View.GONE); }

    private PendingIntent setIntent(String action, int code, String key, String r, String effort) {
        Intent i = new Intent(this, RestTimerService.class).setAction(action).putExtra(EXTRA_KEY, key).putExtra(EXTRA_REPS, r);
        if (effort != null) i.putExtra(EXTRA_EFFORT, effort);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Lo común a las notificaciones sin cuenta atrás. */
    private NotificationCompat.Builder base() {
        return new NotificationCompat.Builder(this, CHANNEL_RUNNING)
            .setSmallIcon(R.drawable.ic_stat_ironlog)
            .setColor(accent(this))
            .setShowWhen(false)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setLocalOnly(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openAppIntent());
    }

    /**
     * "Descanso terminado", en la misma notificación que la cuenta atrás, si no hay
     * un entreno en curso (la prueba de sonido): se puede quitar y se va sola.
     */
    private Notification buildDoneNotification() {
        String text = body.isEmpty() ? "¡A por la siguiente serie!" : body;
        return base()
            .setContentTitle("Descanso terminado")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setTimeoutAfter(DONE_VISIBLE_MS)
            .build();
    }

    // ─── Wake lock ──────────────────────────────────────────────────────

    private void acquireWakeLock(long timeoutMs) {
        releaseWakeLock();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "IronLog:RestTimer");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire(timeoutMs);
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
    }

    private static String valueOr(String s, String fallback) {
        return s == null ? fallback : s;
    }
}
