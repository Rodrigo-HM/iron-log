package com.rodrigohm.ironlog;

import static org.junit.Assert.*;

import android.content.Context;
import android.content.Intent;
import java.util.concurrent.TimeUnit;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.util.ReflectionHelpers;

/** Los tres pitidos van en una sola pieza: la separación no depende de lo ocupado que esté el móvil. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class RestBeepsTest {

    private static final long[] OFFSETS = { -2000, -1000, 0 };
    private static final short[] BEEP = tone(8820, 1), LAST = tone(19845, 2);

    private static short[] tone(int n, int v) {
        short[] s = new short[n];
        java.util.Arrays.fill(s, (short) v);
        return s;
    }

    /** Dónde empieza cada pitido, en ms. */
    private static String starts(short[] pcm) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < pcm.length; i++) {
            if (pcm[i] != 0 && (i == 0 || pcm[i - 1] == 0)) out.append(Math.round(i * 1000.0 / RestBeeps.RATE)).append(pcm[i] == 2 ? "L " : " ");
        }
        return out.toString().trim();
    }

    @Test
    public void siempreUnSegundoEntrePitidos() {
        assertEquals(-3500, RestBeeps.startOffset(OFFSETS));
        assertEquals("1500 2500 3500L", starts(RestBeeps.mix(3500, OFFSETS, BEEP, LAST)));
        // El móvil iba ocupado y lo lanza 700 ms tarde: suenan a su hora igual.
        assertEquals("800 1800 2800L", starts(RestBeeps.mix(2800, OFFSETS, BEEP, LAST)));
    }

    @Test
    public void descansoCasiAcabado() {
        // Quedan 1,2 s: el primero ya no llega.
        assertEquals("200 1200L", starts(RestBeeps.mix(1200, OFFSETS, BEEP, LAST)));
        // El último no se pierde aunque vaya un poco tarde.
        assertEquals("0L", starts(RestBeeps.mix(-100, OFFSETS, BEEP, LAST)));
        assertEquals(0, RestBeeps.mix(-5000, OFFSETS, BEEP, LAST).length);
    }

    // ─── En el cronómetro ───────────────────────────────────────────────

    private final Context c = RuntimeEnvironment.getApplication();
    private final RestTimerService timer = Robolectric.buildService(RestTimerService.class).create().get();

    @After
    public void cierra() { timer.onDestroy(); }

    private Object sounding() {
        return ReflectionHelpers.getField(ReflectionHelpers.getField(timer, "beeps"), "track");
    }

    private void order(String action) { timer.onStartCommand(new Intent(c, RestTimerService.class).setAction(action), 0, 1); }

    private void rest(long ms) {
        timer.onStartCommand(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_START)
            .putExtra(RestTimerService.EXTRA_END_AT, System.currentTimeMillis() + ms), 0, 1);
        ShadowLooper.idleMainLooper();
    }

    @Test
    public void saltarOAlargarLosCalla() {
        rest(3000);
        assertNotNull(sounding());
        order(RestTimerService.ACTION_ADD_30);
        ShadowLooper.idleMainLooper();
        assertNull(sounding());
        rest(3000);
        assertNotNull(sounding());
        order(RestTimerService.ACTION_SKIP);
        assertNull(sounding());
    }

    @Test
    public void elUltimoPitidoSuenaEntero() {
        rest(3000);
        ShadowLooper.idleMainLooper(3900, TimeUnit.MILLISECONDS); // 0,9 s después del final
        assertNotNull(sounding());
        ShadowLooper.idleMainLooper(2, TimeUnit.SECONDS);
        assertNull(sounding());
    }
}
