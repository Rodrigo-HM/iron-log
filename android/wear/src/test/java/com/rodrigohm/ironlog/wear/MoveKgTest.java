package com.rodrigohm.ironlog.wear;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** Los botones − y + del peso, igual que deslizar el dedo en el móvil (kgMover, en machine.js). */
public class MoveKgTest {

    private static void moves(double from, int sign, double step, double to) {
        assertEquals(to, MainActivity.moveKg(from, sign, step), 0.001);
    }

    @Test
    public void deUnoEnUnoCaeEnKilosEnteros() {
        moves(81, 1, 1, 82);
        moves(81.3, 1, 1, 82);
        moves(81.3, -1, 1, 81);
        moves(0.5, -1, 1, 0);
    }

    @Test
    public void conOtroSaltoSumaElSalto() {
        moves(60, 1, 2.5, 62.5);
        moves(1.25, -1, 2.5, 0);
    }
}
