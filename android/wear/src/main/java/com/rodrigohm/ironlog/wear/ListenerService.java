package com.rodrigohm.ironlog.wear;

import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.WearableListenerService;

/** Recibe lo que manda el móvil aunque la app del reloj esté cerrada. */
public class ListenerService extends WearableListenerService {

    @Override
    public void onDataChanged(DataEventBuffer events) {
        Store store = Store.get(this);
        for (DataEvent ev : events) {
            DataItem item = ev.getDataItem();
            String path = item.getUri() != null ? item.getUri().getPath() : null;
            if (PhoneLink.SESSION.equals(path)) {
                if (ev.getType() == DataEvent.TYPE_DELETED) store.onSnapshot(null);
                else store.onSnapshot(PhoneLink.json(item));
            } else if (PhoneLink.MENU.equals(path)) {
                store.onMenu(ev.getType() == DataEvent.TYPE_DELETED ? null : PhoneLink.json(item));
            } else if (PhoneLink.REST.equals(path) && ev.getType() == DataEvent.TYPE_CHANGED) {
                store.onPhoneRest(PhoneLink.json(item));
            } else if (PhoneLink.MUSIC.equals(path)) {
                if (ev.getType() == DataEvent.TYPE_DELETED) Music.set(null, null);
                else if (MainActivity.visible) Music.refresh(this); // si no se ve, se lee al abrir
            }
        }
    }
}
