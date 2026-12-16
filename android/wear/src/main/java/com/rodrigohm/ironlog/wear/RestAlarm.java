package com.rodrigohm.ironlog.wear;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

/**
 * Fin del descanso en el reloj: alarma exacta (funciona con la pantalla
 * apagada), vibración fuerte y un aviso que abre la app.
 */
public class RestAlarm extends BroadcastReceiver {

    private static final String EXTRA_END_AT = "endAt";
    private static final String CHANNEL = "rest_done";
    private static final int NOTIF_ID = 2;

    static void schedule(Context ctx, long endAt) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = pending(ctx, endAt);
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
        }
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTIF_ID);
    }

    static void cancel(Context ctx) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(pending(ctx, 0));
    }

    private static PendingIntent pending(Context ctx, long endAt) {
        Intent i = new Intent(ctx, RestAlarm.class);
        i.putExtra(EXTRA_END_AT, endAt);
        return PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        long endAt = intent.getLongExtra(EXTRA_END_AT, 0);
        vibrate(ctx);
        Store.get(ctx).restFinished(endAt);
        if (!MainActivity.visible) notifyDone(ctx);
    }

    static void vibrate(Context ctx) {
        Vibrator v = ctx.getSystemService(Vibrator.class);
        if (v == null || !v.hasVibrator()) return;
        v.vibrate(VibrationEffect.createWaveform(new long[] { 0, 400, 150, 400, 150, 600 }, -1));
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
