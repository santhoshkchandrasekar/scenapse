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
    // A start can wait on the microphone question. If the page lets go (stop or abort) before the mic opens, that
    // start must not open it later with nobody listening: every start, stop and abort moves this counter on, and a
    // start that finds it moved drops itself. (Same fix as iOS, Dec 9.)
    private final java.util.concurrent.atomic.AtomicInteger gen = new java.util.concurrent.atomic.AtomicInteger();
    private volatile boolean pending;

    @PluginMethod
    public void available(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        o.put("mic", getPermissionState("mic") == PermissionState.GRANTED);
        call.resolve(o);
    }

    @PluginMethod
    public void start(PluginCall call) {
        call.getData().put("gen", gen.incrementAndGet());
        pending = true;
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            // first use: ask; once allowed it starts listening straight away
            requestPermissionForAlias("mic", call, "afterMic");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void afterMic(PluginCall call) {
        if (call.getInt("gen", -1) != gen.get()) { call.resolve(); return; }   // let go while the question was up
        if (getPermissionState("mic") == PermissionState.GRANTED) { begin(call); return; } // allowed: listen now
        pending = false;
        JSObject e = new JSObject();
        e.put("code", "not-allowed");
        e.put("message", "Microphone not allowed.");
        notifyListeners("error", e);
        notifyListeners("end", new JSObject());
        call.resolve();
    }

    /** The language asked for (the page passes navigator.language); a bad or unsupported tag falls back to en-US. */
    private String lang = "en-US";

    static String cleanLang(String l) {
        if (l == null) return "en-US";
        l = l.trim().replace('_', '-');
        return l.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*") ? l : "en-US";
    }

    private void begin(PluginCall call) {
        lang = cleanLang(call.getString("lang", "en-US"));
        final int g = call.getInt("gen", -1);
        main.post(() -> {
            if (g != gen.get()) { call.resolve(); return; }   // a stop or abort came first: stay closed
            pending = false;
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                JSObject e = new JSObject();
                e.put("code", "unavailable");
                e.put("message", "This phone has no speech recognizer.");
                notifyListeners("error", e);
                notifyListeners("end", new JSObject());
                call.resolve();
                return;
            }
            listen(lang);
            call.resolve();
        });
    }

    private void listen(String l) {
        release();
        sr = SpeechRecognizer.createSpeechRecognizer(getContext());
        sr.setRecognitionListener(new Listener());
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, l);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
        i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        sr.startListening(i);
    }

    /** Let go: finish and deliver what was heard. */
    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (sr != null) sr.stopListening();
            else if (pending) { gen.incrementAndGet(); pending = false; notifyListeners("end", new JSObject()); }   // let go before the mic opened
            call.resolve();
        });
    }

    @PluginMethod
    public void abort(PluginCall call) {
        gen.incrementAndGet(); pending = false;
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
            // 12 = ERROR_LANGUAGE_NOT_SUPPORTED, 13 = ERROR_LANGUAGE_UNAVAILABLE (Android 12+): try once more in en-US.
            if ((code == 12 || code == 13) && !"en-US".equals(lang)) { lang = "en-US"; main.post(() -> listen("en-US")); return; }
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
