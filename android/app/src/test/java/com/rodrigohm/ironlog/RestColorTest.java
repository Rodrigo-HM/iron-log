package com.rodrigohm.ironlog;

import static org.junit.Assert.assertEquals;

import android.content.Context;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

/** La notificación del descanso usa el color elegido en Ajustes. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class RestColorTest {

    @Test
    public void color() {
        Context c = RuntimeEnvironment.getApplication();
        assertEquals(0xFFFF4500, RestTimerService.accent(c));
        RestTimerService.setAccent(c, "#2f6bff");
        assertEquals(0xFF2F6BFF, RestTimerService.accent(c));
        RestTimerService.setAccent(c, "raro");
        assertEquals(0xFFFF4500, RestTimerService.accent(c));
    }

    /** Pintada de verdad: Android rechaza la notificación entera si algo no se puede cambiar. */
    private static void painted(int layout, boolean expanded) {
        Context c = RuntimeEnvironment.getApplication();
        RestTimerService.setAccent(c, "#2f6bff");
        RestTimerService s = Robolectric.buildService(RestTimerService.class).get();
        View v = s.restView(layout, expanded).apply(c, new FrameLayout(c));
        assertEquals(0xFF2F6BFF, ((TextView) v.findViewById(R.id.notif_set)).getCurrentTextColor());
        if (expanded && android.os.Build.VERSION.SDK_INT >= 31) {
            assertEquals(0xFF2F6BFF, ((ProgressBar) v.findViewById(R.id.notif_progress)).getProgressTintList().getDefaultColor());
        }
    }

    @Test
    @Config(sdk = {30, 34})
    public void notificacion() {
        painted(R.layout.notif_rest_expanded, true);
        painted(R.layout.notif_rest_collapsed, false);
    }
}
