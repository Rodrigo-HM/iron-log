package com.rodrigohm.ironlog.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.View;

/** Cuenta atrás del descanso: anillo que se vacía y el tiempo en grande. */
public class RingView extends View {

    private final int accent;
    private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint time = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint label = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();
    private long leftMs = 0;
    private long totalMs = 1;

    public RingView(Context ctx) {
        super(ctx);
        accent = Store.get(ctx).accent();
        float d = ctx.getResources().getDisplayMetrics().density;
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(7 * d);
        track.setColor(0x33FFFFFF); // sobre negro o sobre la carátula
        arc.setStyle(Paint.Style.STROKE);
        arc.setStrokeWidth(7 * d);
        arc.setStrokeCap(Paint.Cap.ROUND);
        arc.setColor(accent);
        time.setColor(Color.WHITE);
        time.setTextAlign(Paint.Align.CENTER);
        time.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        label.setColor(0xFFB8B8B8);
        label.setTextAlign(Paint.Align.CENTER);
    }

    void set(long leftMs, long totalMs) {
        this.leftMs = Math.max(0, leftMs);
        this.totalMs = Math.max(1, totalMs);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = getWidth(), h = getHeight();
        float s = Math.min(w, h);
        float inset = track.getStrokeWidth() / 2 + 2;
        box.set((w - s) / 2 + inset, (h - s) / 2 + inset, (w + s) / 2 - inset, (h + s) / 2 - inset);
        c.drawOval(box, track);
        float frac = Math.min(1f, leftMs / (float) totalMs);
        boolean warn = leftMs <= 10_000;
        arc.setColor(warn ? Color.WHITE : accent);
        c.drawArc(box, -90, 360 * frac, false, arc);

        long sec = (leftMs + 999) / 1000;
        String t = (sec / 60) + ":" + String.format(java.util.Locale.ROOT, "%02d", sec % 60);
        time.setTextSize(s * 0.30f);
        time.setColor(warn ? accent : Color.WHITE);
        Paint.FontMetrics fm = time.getFontMetrics();
        float cy = h / 2 - (fm.ascent + fm.descent) / 2;
        c.drawText(t, w / 2, cy, time);
        label.setTextSize(s * 0.085f);
        c.drawText("DESCANSO", w / 2, cy - s * 0.25f, label);
    }
}
