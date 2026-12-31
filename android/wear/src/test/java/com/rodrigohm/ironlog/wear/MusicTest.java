package com.rodrigohm.ironlog.wear;

import static org.junit.Assert.*;

import android.content.Context;
import java.util.concurrent.TimeUnit;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;

/** Al desbloquear el reloj se lee la canción; si no se puede, se vuelve a intentar (Rodrigo, 31/12/2026). */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 33, application = android.app.Application.class)
public class MusicTest {

    private final Context c = RuntimeEnvironment.getApplication();
    private final Music.Source real = Music.source;
    private volatile int reads = 0;
    private volatile int worksAt = 99;

    @Before
    public void mira() {
        Music.source = ctx -> ++reads >= worksAt;
        MainActivity.visible = true;
    }

    @After
    public void deja() {
        MainActivity.visible = false;
        pasan(10);
        Music.source = real;
    }

    private void pasan(int seconds) {
        for (int i = 0; i <= seconds; i++) {
            try { Music.io.submit(() -> {}).get(); } catch (Exception e) { throw new AssertionError(e); }
            ShadowLooper.idleMainLooper(1, TimeUnit.SECONDS);
        }
    }

    @Test
    public void siFallaSeRepiteHastaLeerla() {
        worksAt = 3;
        Music.refresh(c);
        pasan(30);
        assertEquals(3, reads);
    }

    @Test
    public void noInsisteSinFin() {
        Music.refresh(c);
        pasan(60);
        assertEquals(1 + Music.RETRIES, reads);
    }

    @Test
    public void conLaPantallaApagadaNoInsiste() {
        Music.refresh(c);
        MainActivity.visible = false;
        pasan(30);
        assertEquals(1, reads);
    }
}
