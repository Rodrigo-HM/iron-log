package com.rodrigohm.ironlog;

import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Logger;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    // Al volver a la app se comprueba que la parte web responde y tiene algo
    // pintado. Si Android/MIUI la ha matado en segundo plano o se ha quedado
    // vacía, se recarga en vez de dejar la pantalla en gris.
    private static final long CHECK_DELAY_MS = 800;
    private static final long CHECK_TIMEOUT_MS = 4000;
    private static final long MIN_BETWEEN_RECOVERIES_MS = 30000;
    private static final String CHECK_JS =
        "(function(){var r=document.getElementById('root');" +
        "if(document.readyState!=='complete')return 'loading';" +
        "return (r&&r.childElementCount>0)?'ok':'empty';})()";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean wentToBackground = false;
    private boolean rendererGone = false;
    private long lastRecoveryAt = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestTimerPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(WearBridgePlugin.class);
        registerPlugin(FileSaverPlugin.class);
        registerPlugin(VoicePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(Color.parseColor("#0a0a0a"));
            bridge.addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    // Sin esto Android cierra la app o deja la vista muerta.
                    Logger.warn("IronLog", "WebView renderer gone; recreating activity");
                    rendererGone = true;
                    handler.post(() -> recreate());
                    return true;
                }
            });
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        wentToBackground = true;
    }

    @Override
    public void onResume() {
        super.onResume();
        if (!wentToBackground || rendererGone) return;
        wentToBackground = false;
        handler.postDelayed(this::checkWebView, CHECK_DELAY_MS);
    }

    private void checkWebView() {
        if (bridge == null || bridge.getWebView() == null || isFinishing()) return;
        final boolean[] answered = { false };
        final Runnable onTimeout = () -> {
            if (!answered[0]) recover("no responde");
        };
        handler.postDelayed(onTimeout, CHECK_TIMEOUT_MS);
        try {
            bridge.getWebView().evaluateJavascript(CHECK_JS, value -> {
                answered[0] = true;
                handler.removeCallbacks(onTimeout);
                if (value != null && value.contains("empty")) recover("vacía");
            });
        } catch (Exception e) {
            handler.removeCallbacks(onTimeout);
            recover("error " + e.getMessage());
        }
    }

    private void recover(String reason) {
        long now = SystemClock.elapsedRealtime();
        if (now - lastRecoveryAt < MIN_BETWEEN_RECOVERIES_MS) return;
        lastRecoveryAt = now;
        Logger.warn("IronLog", "WebView " + reason + " al volver; recargando");
        recreate();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
