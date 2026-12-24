package com.rodrigohm.ironlog;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Dictado con el reconocimiento de voz del móvil.
 *
 * listen(): escucha una frase y devuelve { text }, vacío si no ha oído nada, y
 * { end: true } si se ha salido de la app.
 * Mientras, avisa con el evento "words" de lo que va entendiendo. Quien quiera
 * seguir escuchando vuelve a llamar (src/adapters/voice.js).
 * stop(): acaba ya, con lo que se haya entendido.
 * El reconocedor solo se puede tocar desde el hilo principal.
 */
@CapacitorPlugin(
    name = "Voice",
    permissions = @Permission(alias = VoicePlugin.MICROPHONE, strings = { Manifest.permission.RECORD_AUDIO })
)
public class VoicePlugin extends Plugin implements RecognitionListener {

    static final String MICROPHONE = "microphone";
    // Al parar, algunos móviles no contestan: se da por acabado con lo que haya.
    private static final long STOP_WAIT_MS = 1500;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable giveUp = () -> finish(false);
    private SpeechRecognizer recognizer;
    private PluginCall listening;
    private String heard = "";
    private boolean stopping = false;

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) main.post(() -> begin(call));
        else requestPermissionForAlias(MICROPHONE, call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) main.post(() -> begin(call));
        else call.reject("Permite el micrófono a Iron Log para poder dictar");
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (listening != null) {
                stopping = true;
                recognizer.stopListening();
                main.postDelayed(giveUp, STOP_WAIT_MS);
            }
            call.resolve();
        });
    }

    private void begin(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("Este móvil no tiene reconocimiento de voz");
            return;
        }
        finish(false);
        listening = call;
        heard = "";
        stopping = false;
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(this);
        }
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            // Con comas y mayúsculas.
            intent.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY);
        }
        recognizer.startListening(intent);
    }

    private void finish(boolean end) {
        main.removeCallbacks(giveUp);
        if (listening == null) return;
        PluginCall call = listening;
        listening = null;
        call.resolve(new JSObject().put("text", heard).put("end", end));
    }

    private void close() {
        finish(true);
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    private static String best(Bundle results) {
        ArrayList<String> options = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return options == null || options.isEmpty() || options.get(0) == null ? "" : options.get(0);
    }

    @Override
    public void onPartialResults(Bundle results) {
        String text = best(results);
        if (listening == null || text.isEmpty()) return;
        heard = text;
        notifyListeners("words", new JSObject().put("text", text));
    }

    @Override
    public void onResults(Bundle results) {
        String text = best(results);
        if (!text.isEmpty()) heard = text;
        finish(false);
    }

    @Override
    public void onError(int error) {
        boolean nothingHeard = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
        if (nothingHeard || stopping || !heard.isEmpty() || listening == null) {
            finish(false);
            return;
        }
        PluginCall call = listening;
        listening = null;
        boolean network = error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT;
        call.reject(network ? "Sin conexión no se puede dictar" : "No se ha podido escuchar (error " + error + ")");
        close();
    }

    /** Fuera de la app no se escucha. */
    @Override
    protected void handleOnPause() {
        close();
    }

    @Override
    protected void handleOnDestroy() {
        close();
    }

    @Override
    public void onReadyForSpeech(Bundle params) {}

    @Override
    public void onBeginningOfSpeech() {}

    @Override
    public void onRmsChanged(float rmsdB) {}

    @Override
    public void onBufferReceived(byte[] buffer) {}

    @Override
    public void onEndOfSpeech() {}

    @Override
    public void onEvent(int eventType, Bundle params) {}
}
