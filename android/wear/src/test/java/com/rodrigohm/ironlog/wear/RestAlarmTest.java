package com.rodrigohm.ironlog.wear;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.os.Vibrator;
import java.util.concurrent.TimeUnit;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowAlarmManager;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.shadows.ShadowVibrator;

/** La vibración del reloj va con los pitidos del móvil: a 2 s, a 1 s y al acabar. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class RestAlarmTest {

    private final Context ctx = RuntimeEnvironment.getApplication();
    private final ShadowVibrator vibrator = Shadow.extract(ctx.getSystemService(Vibrator.class));

    @After
    public void quiet() { RestAlarm.cancel(ctx); }

    private ShadowAlarmManager.ScheduledAlarm alarm() {
        ShadowAlarmManager am = Shadow.extract(ctx.getSystemService(AlarmManager.class));
        return am.getNextScheduledAlarm();
    }

    private void ring(long endAt) {
        new RestAlarm().onReceive(ctx, new Intent().putExtra("endAt", endAt));
    }

    @Test
    public void unToquePorPitidoYElUltimoLargo() {
        assertArrayEquals(new long[] { 0, 250, 750, 250, 750, 800 }, RestAlarm.pattern(2000));
    }

    @Test
    public void siLaAlarmaLlegaTardeSigueCuadradaConElFinal() {
        assertArrayEquals(new long[] { 0, 250, 650, 250, 750, 800 }, RestAlarm.pattern(1900)); // el primero, un pelín tarde
        assertArrayEquals(new long[] { 500, 250, 750, 800 }, RestAlarm.pattern(1500));         // el primero ya pasó
        assertArrayEquals(new long[] { 400, 800 }, RestAlarm.pattern(400));
        assertArrayEquals(new long[] { 0, 800 }, RestAlarm.pattern(-300));                     // el final no se pierde nunca
    }

    @Test
    public void laAlarmaSaltaConElPrimerPitido() {
        long endAt = System.currentTimeMillis() + 90_000;
        RestAlarm.schedule(ctx, endAt);
        assertEquals(endAt - 2000, alarm().getTriggerAtMs());
    }

    @Test
    public void siSeSumanSegundosMientrasVibraSeCalla() {
        long endAt = System.currentTimeMillis() + 2000;
        ring(endAt);
        assertTrue(vibrator.isVibrating());
        RestAlarm.schedule(ctx, endAt + 30_000);
        assertTrue(vibrator.isCancelled());
        assertEquals(endAt + 28_000, alarm().getTriggerAtMs());
    }

    @Test
    public void elMovilRepiteElMismoDescansoYNoVibraDosVeces() {
        long endAt = System.currentTimeMillis() + 2000;
        ring(endAt);
        RestAlarm.schedule(ctx, endAt);
        assertTrue(!vibrator.isCancelled());
        assertNull(alarm());
    }

    @Test
    public void elDescansoAcabaAlFinalYNoConElPrimerToque() throws Exception {
        long endAt = System.currentTimeMillis() + 2000;
        Store st = Store.get(ctx);
        st.onPhoneRest(new org.json.JSONObject().put("endAt", endAt).put("total", 2000).put("ts", endAt));
        ring(endAt);
        assertTrue(st.rest() != null);
        ShadowLooper.idleMainLooper(2100, TimeUnit.MILLISECONDS);
        assertNull(st.rest());
    }
}
