package com.rodrigohm.ironlog.wear;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

/**
 * Fin del descanso en el reloj: alarma exacta (funciona con la pantalla
 * apagada), vibración a la vez que los pitidos del móvil y un aviso que abre
 * la app. La alarma salta con el primer pitido y el descanso acaba con el último.
 */
public class RestAlarm extends BroadcastReceiver {

    private static final String EXTRA_END_AT = "endAt";
    private static final String CHANNEL = "rest_done";
    private static final int NOTIF_ID = 2;

    /** Un toque por pitido, en ms antes del final (los de BEEP_OFFSETS_MS, en restTimer.js), y lo que dura. */
    private static final long[] BEFORE = { 2000, 1000, 0 };
    private static final long[] ON = { 250, 250, 800 };
    private static final long LATE = 150; // más tarde que esto, ese toque ya no va con su pitido

    // Mientras vibra: qué descanso es y cómo dejarlo a medias.
    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static long ringing = 0;
    private static Runnable release;

    /** Vibración (apagado, encendido, …) cuando quedan `left` ms. El toque final no se pierde nunca. */
    static long[] pattern(long left) {
        java.util.List<Long> out = new java.util.ArrayList<>();
        long t = 0;
        for (int i = 0; i < BEFORE.length; i++) {
            long at = left - BEFORE[i];
            if (at < -LATE && BEFORE[i] > 0) continue;
            at = Math.max(t, at);
            out.add(at - t);
            out.add(ON[i]);
            t = at + ON[i];
        }
        long[] p = new long[out.size()];
        for (int i = 0; i < p.length; i++) p[i] = out.get(i);
        return p;
    }

    static synchronized void schedule(Context ctx, long endAt) {
        if (ringing == endAt) return; // el móvil repite el mismo descanso y ya está vibrando
        hush(ctx);
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = pending(ctx, endAt);
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt - BEFORE[0], pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt - BEFORE[0], pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt - BEFORE[0], pi);
        }
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTIF_ID);
    }

    static synchronized void cancel(Context ctx) {
        hush(ctx);
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(pending(ctx, 0));
    }

    private static PendingIntent pending(Context ctx, long endAt) {
        Intent i = new Intent(ctx, RestAlarm.class);
        i.putExtra(EXTRA_END_AT, endAt);
        return PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Si estaba vibrando, se calla y ya no da ese descanso por acabado. */
    private static void hush(Context ctx) {
        if (ringing == 0) return;
        Vibrator v = ctx.getSystemService(Vibrator.class);
        if (v != null) v.cancel();
        handler.removeCallbacksAndMessages(null);
        ringing = 0;
        release.run();
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        long endAt = intent.getLongExtra(EXTRA_END_AT, 0);
        Context app = ctx.getApplicationContext();
        long left = endAt - System.currentTimeMillis();
        PendingResult result = goAsync();
        synchronized (RestAlarm.class) {
            hush(app);
            // Despierto hasta el final, aunque la pantalla esté apagada.
            PowerManager pm = app.getSystemService(PowerManager.class);
            PowerManager.WakeLock lock = pm == null ? null : pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ironlog:rest");
            if (lock != null) lock.acquire(BEFORE[0] + 3_000);
            ringing = endAt;
            release = () -> {
                if (lock != null && lock.isHeld()) lock.release();
                if (result != null) result.finish();
            };
            Vibrator v = app.getSystemService(Vibrator.class);
            if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createWaveform(pattern(left), -1));
            handler.postDelayed(() -> finish(app, endAt), Math.max(0, left));
        }
    }

    private static void finish(Context ctx, long endAt) {
        Runnable done;
        synchronized (RestAlarm.class) {
            if (ringing != endAt) return;
            done = release;
            ringing = 0;
        }
        // Fuera del candado: Store tiene el suyo y también llama aquí.
        Store.get(ctx).restFinished(endAt);
        if (!MainActivity.visible) notifyDone(ctx);
        done.run();
    }

    private static void notifyDone(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Fin del descanso", NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(false); // ya vibra la alarma
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
        Intent open = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        java.util.List<org.json.JSONObject> left = Store.get(ctx).steps();
        String text = left.isEmpty() ? "¡Ya está!" : left.get(0).optString("name") + " · " + left.get(0).optString("setText");
        try {
            nm.notify(NOTIF_ID, new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_ironlog)
                .setContentTitle("Descanso terminado")
                .setContentText(text)
                .setAutoCancel(true)
                .setTimeoutAfter(120_000)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(pi)
                .build());
        } catch (SecurityException ignored) {}
    }
}
