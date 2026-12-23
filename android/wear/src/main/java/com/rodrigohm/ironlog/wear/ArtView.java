package com.rodrigohm.ironlog.wear;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;

/**
 * Carátula de fondo, oscurecida: más en el centro (donde van los textos) y menos
 * en el borde. Al deslizar para pasar canción se mueve con el dedo y se va.
 */
class ArtView extends View {

    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final Paint shade = new Paint();
    private final Rect src = new Rect();
    private final RectF dst = new RectF();
    private Bitmap art;
    private float dx = 0;
    private ValueAnimator anim;

    ArtView(Context ctx) { super(ctx); }

    boolean has() { return art != null; }

    /** Carátula nueva (aparece suavemente) o null para fondo negro. */
    void set(Bitmap b) { set(b, false); }

    /** same = la misma canción, con mejor imagen. */
    void set(Bitmap b, boolean same) {
        if (b == art && dx == 0) return;
        if (same && b != null && art != null && dx == 0) {
            art = b; // si aún está apareciendo, sigue
            invalidate();
            return;
        }
        stop();
        boolean fade = b != null;
        art = b;
        dx = 0;
        paint.setAlpha(255);
        if (fade) run(0, 255, 300, v -> paint.setAlpha(Math.round(v)), null);
        invalidate();
    }

    void drag(float x) {
        stop();
        paint.setAlpha(255);
        dx = Math.min(0, x);
        invalidate();
    }

    /** No ha llegado a pasar canción: vuelve a su sitio. */
    void back() { run(dx, 0, 180, v -> dx = v, null); }

    /** Se va por la izquierda. */
    void leave() { run(dx, -getWidth(), 180, v -> dx = v, () -> { art = null; dx = 0; }); }

    private interface Step { void to(float v); }

    private void run(float from, float to, long ms, Step step, Runnable end) {
        stop();
        ValueAnimator a = ValueAnimator.ofFloat(from, to);
        a.setDuration(ms);
        a.addUpdateListener(x -> {
            step.to((Float) x.getAnimatedValue());
            if (end != null && x.getAnimatedFraction() >= 1f) end.run();
            invalidate();
        });
        anim = a;
        a.start();
    }

    private void stop() {
        if (anim != null) {
            anim.removeAllUpdateListeners();
            anim.cancel();
            anim = null;
        }
    }

    @Override
    protected void onSizeChanged(int w, int h, int ow, int oh) {
        float r = Math.max(1, Math.max(w, h) / 2f);
        shade.setShader(new RadialGradient(w / 2f, h / 2f, r,
            new int[] { Color.argb(204, 0, 0, 0), Color.argb(204, 0, 0, 0), Color.argb(158, 0, 0, 0) },
            new float[] { 0f, 0.45f, 1f }, Shader.TileMode.CLAMP));
    }

    @Override
    protected void onDraw(Canvas c) {
        if (art == null) return;
        int side = Math.min(art.getWidth(), art.getHeight());
        int x = (art.getWidth() - side) / 2, y = (art.getHeight() - side) / 2;
        src.set(x, y, x + side, y + side);
        float s = Math.max(getWidth(), getHeight());
        float left = (getWidth() - s) / 2f + dx, top = (getHeight() - s) / 2f;
        dst.set(left, top, left + s, top + s);
        c.drawBitmap(art, src, dst, paint);
        c.drawRect(0, 0, getWidth(), getHeight(), shade);
    }
}
