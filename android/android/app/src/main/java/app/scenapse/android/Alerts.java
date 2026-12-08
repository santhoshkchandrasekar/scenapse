package app.scenapse.android;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Your REelVIEW is ready" / "Your Splice is ready" as a local notification (Dec 7 2026, Santhosh: opt-in, off by default).
 * The recorder's 10 s ping reply carries {notify, alerts:[{id, kind, watch_id, splice_id, title, at_ms}]}. The server
 * sends alerts to a phone token only when the viewer said yes at sign-up, and this class checks notify again.
 * Each alert id is shown once; an old server without these fields means nothing happens.
 */
final class Alerts {
    private Alerts() { }

    static final String CHANNEL = "ready";
    private static final String PREFS = "scenapse-alerts", SHOWN = "shown";

    /** Pure part, tested off-device: which alerts in the reply are new, given the ids already shown ("|a|b|"). */
    static JSONArray fresh(JSONObject reply, String shown) {
        JSONArray out = new JSONArray();
        if (reply == null || !reply.optBoolean("notify", false)) return out;
        JSONArray a = reply.optJSONArray("alerts");
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            String id = o.optString("id", "");
            String kind = o.optString("kind", "");
            if (id.isEmpty() || !("reelview_ready".equals(kind) || "splice_ready".equals(kind))) continue;
            if (shown.contains("|" + id + "|")) continue;
            out.put(o);
        }
        return out;
    }

    static String heading(JSONObject o) {
        return "splice_ready".equals(o.optString("kind")) ? "Your Splice is ready" : "Your REelVIEW is ready";
    }

    static void handle(Context ctx, JSONObject reply) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String shown = p.getString(SHOWN, "|");
            JSONArray news = fresh(reply, shown);
            if (news.length() == 0) return;
            NotificationManagerCompat nmc = NotificationManagerCompat.from(ctx);
            boolean can = nmc.areNotificationsEnabled();
            if (can && Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = ctx.getSystemService(NotificationManager.class);
                if (nm != null && nm.getNotificationChannel(CHANNEL) == null)
                    nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Ready to open", NotificationManager.IMPORTANCE_DEFAULT));
            }
            StringBuilder sb = new StringBuilder(shown);
            for (int i = 0; i < news.length(); i++) {
                JSONObject o = news.getJSONObject(i);
                String id = o.optString("id");
                sb.append(id).append('|');
                if (!can) continue;   // permission off: remember the id anyway, the Rack alert in the app still shows it
                Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
                if (open == null) continue;
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                PendingIntent pi = PendingIntent.getActivity(ctx, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                String title = o.optString("title", "");
                try {
                    nmc.notify("alert-" + id, 0, new NotificationCompat.Builder(ctx, CHANNEL)
                        .setSmallIcon(R.drawable.ic_wire)
                        .setContentTitle(heading(o))
                        .setContentText(title)
                        .setContentIntent(pi)
                        .setAutoCancel(true)
                        .build());
                } catch (SecurityException ignored) { }
            }
            String s = sb.toString();
            if (s.length() > 4000) s = "|" + s.substring(s.length() - 3000).replaceFirst("^[^|]*\\|", "");
            p.edit().putString(SHOWN, s).apply();
        } catch (Exception ignored) { }
    }
}
