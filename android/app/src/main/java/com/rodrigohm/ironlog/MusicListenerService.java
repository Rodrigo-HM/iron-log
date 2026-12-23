package com.rodrigohm.ironlog;

import android.service.notification.NotificationListenerService;

/**
 * Existe solo para que Android ofrezca el permiso "Acceso a notificaciones", que
 * es el que deja ver qué canción suena (MusicWatch). NO lee notificaciones: no
 * implementa onNotificationPosted y en el manifiesto pide que no le llegue ninguna.
 */
public class MusicListenerService extends NotificationListenerService {

    @Override
    public void onListenerConnected() { MusicWatch.check(this); } // permiso recién dado

    @Override
    public void onListenerDisconnected() { MusicWatch.check(this); }
}
