package com.rodrigohm.ironlog.wear;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.wear.ongoing.OngoingActivity;
import androidx.wear.ongoing.Status;
import java.util.List;
import org.json.JSONObject;

/**
 * Mientras haya un entreno en el móvil, el reloj muestra el icono de Iron Log
 * en la esfera ("actividad en curso"): un toque y se vuelve a la app.
 */
final class Ongoing {

    private static final String CHANNEL = "session";
    private static final int NOTIF_ID = 1;

    private Ongoing() {}

    static void update(Context ctx, Store store) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (!store.hasSession()) {
            nm.cancel(NOTIF_ID);
            return;
        }
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Entreno en curso", NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);

        Intent open = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        List<JSONObject> left = store.steps();
        String text = store.isFinishing() ? "Guardando en el móvil…"
            : left.isEmpty() ? "Entreno completo" : left.get(0).optString("name");

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ironlog)
            .setContentTitle("Iron Log")
            .setContentText(text)
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setContentIntent(pi);

        Status status = new Status.Builder()
            .addTemplate(text)
            .build();
        new OngoingActivity.Builder(ctx, NOTIF_ID, b)
            .setStaticIcon(R.drawable.ic_stat_ironlog)
            .setTouchIntent(pi)
            .setStatus(status)
            .build()
            .apply(ctx);
        try {
            nm.notify(NOTIF_ID, b.build());
        } catch (SecurityException ignored) {
            // Sin permiso de notificaciones no hay icono en la esfera.
        }
    }
}
