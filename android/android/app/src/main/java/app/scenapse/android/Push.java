package app.scenapse.android;

import android.content.Context;
import android.content.SharedPreferences;

import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Push (Dec 31 2026): notifications reach the phone's bar with Scenapse closed and no Watch recording.
 *
 * Until now a closed app could only show booked Watch reminders (its own clock, Alerts.schedule). Everything the
 * server knows first, a seat kept for the viewer, a friend's answer, "The credits rolled", a REelVIEW or a Splice
 * that is ready, was read by a ping that runs only while the app is open or recording.
 *
 * How it works
 *  - After sign-in the page hands over the server and the phone's sign-in (WireRecorder.pushOn). The app asks
 *    Firebase Cloud Messaging for this install's address and gives it to the server (POST /api/devices/push).
 *  - When something is waiting, the server sends a wake to that address. The wake is empty: no film, no name.
 *  - On a wake (PushService) the app asks the server what is new over its own sign-in, the same ping the recorder
 *    sends, and Alerts posts it. Who hears what is still decided by the switches in Profile, Notifications.
 *  - A build without the Firebase settings file (app/google-services.json, never in the repository) has no Firebase
 *    app: every method here then does nothing and the app behaves as before.
 */
final class Push {
    private Push() { }

    private static final String PREFS = "scenapse-push";
    private static final long AGAIN_MS = 7L * 86400_000;      // the address is handed over again once a week

    static boolean available(Context ctx) {
        try { return !FirebaseApp.getApps(ctx).isEmpty(); } catch (Throwable t) { return false; }
    }

    /** Keep the sign-in for wakes and hand this install's address to the server. False when this build has no push. */
    static boolean on(Context ctx, String server, String token) {
        if (server == null || token == null || token.isEmpty() || !(server.startsWith("https://") || server.startsWith("http://"))) return false;
        final Context app = ctx.getApplicationContext();
        while (server.endsWith("/")) server = server.substring(0, server.length() - 1);
        app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("server", server).putString("token", token).apply();
        if (!available(app)) return false;
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                if (!task.isSuccessful() || task.getResult() == null) return;
                final String address = task.getResult();
                new Thread(() -> give(app, address, false), "push-address").start();
            });
        } catch (Throwable t) {
            return false;
        }
        return true;
    }

    /** Signed out: forget the sign-in and ask Firebase to retire the address, so this install is woken for nobody. */
    static void off(Context ctx) {
        final Context app = ctx.getApplicationContext();
        app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        if (!available(app)) return;
        try { FirebaseMessaging.getInstance().deleteToken(); } catch (Throwable ignored) { }
    }

    /**
     * Tell the server where this install can be woken. Skipped when the same address was given for the same sign-in
     * in the last week, unless force (Firebase just issued a new address). Never on the main thread.
     */
    static void give(Context ctx, String address, boolean force) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String server = p.getString("server", ""), token = p.getString("token", "");
            if (server.isEmpty() || token.isEmpty() || address == null || address.isEmpty()) return;
            String mark = address + "|" + token.hashCode();
            if (!force && mark.equals(p.getString("given", "")) && System.currentTimeMillis() - p.getLong("givenAt", 0) < AGAIN_MS) return;
            JSONObject b = new JSONObject().put("address", address).put("platform", "android");
            Object[] r = post(server + "/api/devices/push", token, b.toString());
            int code = (Integer) r[0];
            if (code == 200) p.edit().putString("given", mark).putLong("givenAt", System.currentTimeMillis()).apply();
            else if (code == 401) p.edit().clear().apply();          // the sign-in ended somewhere else
        } catch (Exception ignored) { }
    }

    /** A wake arrived: ask the server what is new and let Alerts show it. Runs on the push service's own thread. */
    static void wake(Context ctx) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String server = p.getString("server", ""), token = p.getString("token", "");
            if (server.isEmpty() || token.isEmpty()) return;
            Object[] r = post(server + "/api/devices/ping", token, null);
            int code = (Integer) r[0];
            if (code == 401) { p.edit().clear().apply(); return; }
            if (code != 200) return;
            JSONObject d = new JSONObject((String) r[1]);
            Alerts.handle(ctx, d, MainActivity.inFront);
            Alerts.handleDue(ctx, d);
        } catch (Exception ignored) { }
    }

    /** POST with the phone's sign-in. Answers {status, text}; status 0 when the server could not be reached. */
    private static Object[] post(String url, String token, String json) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(8_000);
            c.setReadTimeout(8_000);
            c.setRequestMethod("POST");
            c.setRequestProperty("Authorization", "Bearer " + token);
            c.setDoOutput(true);
            byte[] body = (json == null ? "" : json).getBytes(StandardCharsets.UTF_8);
            if (json != null) c.setRequestProperty("Content-Type", "application/json");
            c.setFixedLengthStreamingMode(body.length);
            try (OutputStream o = c.getOutputStream()) { o.write(body); }
            int code = c.getResponseCode();
            if (code != 200) return new Object[] { code, "" };
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] tmp = new byte[8192];
                int n;
                while ((n = in.read(tmp)) > 0) bo.write(tmp, 0, n);
            }
            return new Object[] { 200, bo.toString("UTF-8") };
        } catch (Exception e) {
            return new Object[] { 0, "" };
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
