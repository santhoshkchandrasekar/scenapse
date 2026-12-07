package app.scenapse.android;

import android.Manifest;
import android.content.Intent;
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
 * Hold to talk in the Booth. Android WebView has no Web Speech API, so the app gives the page one
 * (app-early.js wraps this plugin as window.SpeechRecognition). Uses the phone's own recognizer,
 * on-device where the phone supports it. Only words come back; no audio is kept or sent by Scenapse.
 *
 * JS: start({lang}) / stop() / abort(); events: "result" {text, final}, "end" {}, "error" {code, message}.
 */
@CapacitorPlugin(
    name = "WireSpeech",
    permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class WireSpeechPlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer sr;

    @PluginMethod
    public void available(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        o.put("mic", getPermissionState("mic") == PermissionState.GRANTED);
        call.resolve(o);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            // first use: ask; once allowed it starts listening straight away
            requestPermissionForAlias("mic", call, "afterMic");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void afterMic(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) { begin(call); return; } // allowed: listen now
        JSObject e = new JSObject();
        e.put("code", "not-allowed");
        e.put("message", "Microphone not allowed.");
        notifyListeners("error", e);
        notifyListeners("end", new JSObject());
        call.resolve();
    }

    private void begin(PluginCall call) {
        final String lang = call.getString("lang", "en-US");
        main.post(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                JSObject e = new JSObject();
                e.put("code", "unavailable");
                e.put("message", "This phone has no speech recognizer.");
                notifyListeners("error", e);
                notifyListeners("end", new JSObject());
                call.resolve();
                return;
            }
            release();
            sr = SpeechRecognizer.createSpeechRecognizer(getContext());
            sr.setRecognitionListener(new Listener());
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            sr.startListening(i);
            call.resolve();
        });
    }

    /** Let go: finish and deliver what was heard. */
    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> { if (sr != null) sr.stopListening(); call.resolve(); });
    }

    @PluginMethod
    public void abort(PluginCall call) {
        main.post(() -> { release(); notifyListeners("end", new JSObject()); call.resolve(); });
    }

    private void release() {
        if (sr != null) { try { sr.cancel(); sr.destroy(); } catch (Exception ignored) { } sr = null; }
    }

    @Override
    protected void handleOnDestroy() { main.post(this::release); }

    private class Listener implements RecognitionListener {
        @Override public void onResults(Bundle b) {
            ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (r != null && !r.isEmpty()) {
                JSObject o = new JSObject();
                o.put("text", r.get(0));
                o.put("final", true);
                notifyListeners("result", o);
            }
            notifyListeners("end", new JSObject());
            release();
        }
        @Override public void onError(int code) {
            JSObject e = new JSObject();
            e.put("code", code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "no-speech"
                : code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed" : "error-" + code);
            e.put("message", "Speech error " + code);
            notifyListeners("error", e);
            notifyListeners("end", new JSObject());
            release();
        }
        @Override public void onReadyForSpeech(Bundle p) { }
        @Override public void onBeginningOfSpeech() { }
        @Override public void onRmsChanged(float v) { }
        @Override public void onBufferReceived(byte[] b) { }
        @Override public void onEndOfSpeech() { }
        @Override public void onPartialResults(Bundle b) { }
        @Override public void onEvent(int t, Bundle p) { }
    }
}
