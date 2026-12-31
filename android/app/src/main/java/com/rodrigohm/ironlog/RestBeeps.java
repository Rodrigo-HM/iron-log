package com.rodrigohm.ironlog;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.Looper;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Los pitidos del final del descanso, en una sola grabación con sus silencios.
 * Antes eran tres sonidos sueltos lanzados cada uno a su hora, y el primero salía
 * tarde si el altavoz o los cascos estaban dormidos, o si el móvil estaba ocupado:
 * se juntaban dos y el tercero quedaba lejos. En una sola pieza la separación es
 * siempre la misma, y el silencio del principio da tiempo a que despierte el sonido.
 */
final class RestBeeps {

    static final int RATE = 44_100; // el de res/raw/rest_beep*.wav (mono, 16 bits)
    static final long LEAD_MS = 1_500;
    private static final long LATE_MS = 500; // más tarde que esto, ese pitido ya no va
    private static final int WAV_HEADER = 44;

    // Canal multimedia: suena con el volumen de la música y por los cascos.
    static final AudioAttributes ATTRS = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final short[] beep, last;
    private AudioTrack track;

    RestBeeps(Context ctx) throws IOException {
        beep = wav(ctx, R.raw.rest_beep);
        last = wav(ctx, R.raw.rest_beep_last);
    }

    /** Cuándo se pone en marcha, en ms respecto al final del descanso. */
    static long startOffset(long[] offsets) {
        long first = 0;
        for (long o : offsets) first = Math.min(first, o);
        return first - LEAD_MS;
    }

    /** La grabación entera cuando quedan `left` ms de descanso. Los pitidos que ya no llegan se quitan. */
    static short[] mix(long left, long[] offsets, short[] beep, short[] last) {
        int[] at = new int[offsets.length];
        int end = 0;
        for (int i = 0; i < offsets.length; i++) {
            long ms = left + offsets[i];
            at[i] = ms < -LATE_MS ? -1 : Math.max(end, (int) (Math.max(0, ms) * RATE / 1000));
            if (at[i] >= 0) end = at[i] + (offsets[i] >= 0 ? last : beep).length;
        }
        short[] out = new short[end];
        for (int i = 0; i < offsets.length; i++) {
            short[] b = offsets[i] >= 0 ? last : beep;
            if (at[i] >= 0) System.arraycopy(b, 0, out, at[i], b.length);
        }
        return out;
    }

    /** Suena desde ya. false: no se ha podido. */
    boolean play(long endAt, long[] offsets) {
        stop();
        AudioTrack t = null;
        try {
            short[] pcm = mix(endAt - System.currentTimeMillis(), offsets, beep, last);
            if (pcm.length == 0) return true;
            byte[] bytes = new byte[pcm.length * 2];
            ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(pcm);
            t = new AudioTrack.Builder()
                .setAudioAttributes(ATTRS)
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(bytes.length)
                .build();
            if (t.write(bytes, 0, bytes.length) != bytes.length) throw new IllegalStateException("sin sitio");
            t.play();
            track = t;
            handler.postDelayed(this::stop, pcm.length * 1000L / RATE + 1_000);
            return true;
        } catch (Exception e) {
            if (t != null) t.release();
            return false;
        }
    }

    void stop() {
        handler.removeCallbacksAndMessages(null);
        if (track != null) track.release();
        track = null;
    }

    private static short[] wav(Context ctx, int res) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = ctx.getResources().openRawResource(res)) {
            byte[] part = new byte[8_192];
            for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
        }
        byte[] b = out.toByteArray();
        short[] pcm = new short[(b.length - WAV_HEADER) / 2];
        ByteBuffer.wrap(b, WAV_HEADER, pcm.length * 2).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
        return pcm;
    }
}
