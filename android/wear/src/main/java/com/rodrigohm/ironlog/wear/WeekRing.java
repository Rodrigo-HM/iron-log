package com.rodrigohm.ironlog.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

/** Borde del menú: un tramo por entreno de la semana, en verde los hechos. Arriba, hueco para la hora. */
class WeekRing extends View {

    private static final float GAP_TOP = 46f; // grados libres arriba

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();
    private int done = 0;
    private int goal = 1;

    WeekRing(Context ctx) {
        super(ctx);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
    }

    void set(int done, int goal) {
        this.done = done;
        this.goal = Math.max(1, goal);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas c) {
        float size = Math.min(getWidth(), getHeight());
        float stroke = size * 0.021f, inset = stroke * 1.2f;
        paint.setStrokeWidth(stroke);
        float x = (getWidth() - size) / 2f, y = (getHeight() - size) / 2f;
        box.set(x + inset, y + inset, x + size - inset, y + size - inset);
        float each = (360f - GAP_TOP) / goal;
        float space = Math.min(6.5f, each * 0.25f);
        for (int i = 0; i < goal; i++) {
            paint.setColor(i < done ? 0xFF4ADE80 : 0xFF333333);
            c.drawArc(box, -90f + GAP_TOP / 2f + i * each + space / 2f, each - space, false, paint);
        }
    }
}
