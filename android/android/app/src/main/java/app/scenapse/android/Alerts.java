package app.scenapse.android;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Local notifications (Dec 7 2026, widened Dec 19 2026). Every kind is opt-in on the server: a phone token is only
 * told what its viewer switched on in Profile, Notifications, so nothing here decides who hears what.
 *  - The recorder's 10 s ping reply carries {notify, alerts:[{id, kind, ...}]} for "Your REelVIEW is ready" and
 *    "Your Splice is ready", {watch_alerts:[...]} for "your Introspect is waiting" when a Watch ends, and
 *    {plan_alerts:[...]} for a seat kept for this viewer and a guest's answer.
 *  - A push wake (Push.java) asks the server the same question the recorder's ping asks and hands the reply here,
 *    so the same alerts arrive with Scenapse closed and no Watch recording.
 *  - A page can post one (WireRecorder.postAlert) and hand over the booked Watch reminders, which this class keeps
 *    on the phone's own clock so they arrive with Scenapse closed (schedule, AlertReceiver).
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

    static void handle(Context ctx, JSONObject reply) { handle(ctx, reply, false); }

    /**
     * quiet: Scenapse is on the screen, where the page itself shows what is new, so each alert is only remembered
     * as shown and nothing is posted (a push wake that arrives while the viewer is looking, Push.java).
     */
    static void handle(Context ctx, JSONObject reply, boolean quiet) {
        try {
            String shown = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(SHOWN, "|");
            JSONArray news = fresh(reply, shown);
            for (int i = 0; i < news.length(); i++) {
                JSONObject o = news.getJSONObject(i);
                if (quiet) remember(ctx, o.optString("id")); else post(ctx, o.optString("id"), heading(o), o.optString("title", ""));
            }
            JSONArray more = extra(reply, ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(SHOWN, "|"));
            for (int i = 0; i < more.length(); i++) {
                JSONObject o = more.getJSONObject(i);
                if (quiet) remember(ctx, o.optString("id")); else post(ctx, o.optString("id"), o.optString("title"), o.optString("body", ""));
            }
        } catch (Exception ignored) { }
    }

    /**
     * After a push wake only: booked Watch reminders this phone holds no alarm of its own for (the Watch was booked
     * on the laptop and Scenapse was not opened here since). Never quiet: a reminder is wanted on any screen.
     */
    static void handleDue(Context ctx, JSONObject reply) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray d = due(reply, p.getString(SHOWN, "|"), p.getString(PLANNED, "[]"));
            String told = "|";                           // newest first: one reminder per booked Watch, the older ones only remembered
            for (int i = 0; i < d.length(); i++) {
                JSONObject o = d.getJSONObject(i);
                String plan = "|" + o.optLong("plan") + "|";
                if (told.contains(plan)) { remember(ctx, o.optString("id")); continue; }
                told += o.optLong("plan") + "|";
                post(ctx, o.optString("id"), o.optString("title"), o.optString("body", ""));
            }
        } catch (Exception ignored) { }
    }

    /** "in 10 min", "in 2 hours", "tomorrow": the same words the page uses (web/shared/notify.js inLead). */
    static String inLead(int m) {
        if (m <= 0) return "now";
        if (m % 1440 == 0) return m == 1440 ? "tomorrow" : "in " + (m / 1440) + " days";
        if (m % 60 == 0) return "in " + (m / 60) + (m == 60 ? " hour" : " hours");
        return "in " + m + " min";
    }

    /**
     * Pure part, tested off-device: the "watch_due" rows of a ping reply as {id, plan, title, body}, newest first,
     * under ids of their own ("due-<plan>-<minutes>"). A booked Watch this phone holds its own reminders for, because
     * an alarm is set (planned, the stored list as text) or one has fired (shown; the page names them
     * "plan-<plan>-<minutes>"), is left to the phone's clock, so no reminder is ever told twice.
     */
    static JSONArray due(JSONObject reply, String shown, String planned) {
        JSONArray out = new JSONArray();
        if (reply == null) return out;
        try {
            JSONArray p = reply.optJSONArray("plan_alerts");
            for (int i = 0; p != null && i < p.length(); i++) {
                JSONObject o = p.optJSONObject(i);
                if (o == null || !"watch_due".equals(o.optString("kind"))) continue;
                long plan = o.optLong("plan_id", 0);
                String film = o.optString("title", "");
                if (plan <= 0 || film.isEmpty()) continue;
                String mine = "plan-" + plan + "-";
                if (shown.contains("|" + mine) || (planned != null && planned.contains("\"" + mine))) continue;
                int lead = Math.max(0, o.optInt("lead_min", 0));
                String id = "due-" + plan + "-" + lead;
                if (shown.contains("|" + id + "|")) continue;
                String place = o.isNull("place") ? "" : o.optString("place", "");
                out.put(new JSONObject().put("id", id).put("plan", plan).put("title", film + " starts " + inLead(lead))
                    .put("body", place.isEmpty() ? "Your booked Watch" : place));
            }
        } catch (Exception ignored) { }
        return out;
    }

    /** Remembered as shown, so it is never posted later. */
    static void remember(Context ctx, String id) {
        try {
            if (id == null || id.isEmpty()) return;
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String shown = p.getString(SHOWN, "|");
            if (shown.contains("|" + id + "|")) return;
            String s = shown + id + "|";
            if (s.length() > 4000) s = "|" + s.substring(s.length() - 3000).replaceFirst("^[^|]*\\|", "");
            p.edit().putString(SHOWN, s).apply();
        } catch (Exception ignored) { }
    }

    /**
     * Pure part, tested off-device: the newer kinds in a ping reply as {id, title, body}, given the ids already shown.
     * Booked Watch reminders ("watch_due") are left out: the page hands those to schedule(), so they are not told twice.
     */
    static JSONArray extra(JSONObject reply, String shown) {
        JSONArray out = new JSONArray();
        if (reply == null) return out;
        try {
            JSONArray w = reply.optJSONArray("watch_alerts");
            for (int i = 0; w != null && i < w.length(); i++) {
                JSONObject o = w.optJSONObject(i);
                if (o == null || !"introspect_waiting".equals(o.optString("kind"))) continue;
                String id = o.optString("id", ""), film = o.optString("title", "");
                if (id.isEmpty() || shown.contains("|" + id + "|")) continue;
                out.put(new JSONObject().put("id", id).put("title", "The credits rolled")
                    .put("body", (film.isEmpty() ? "" : film + ". ") + "What stayed with you?"));
            }
            JSONArray p = reply.optJSONArray("plan_alerts");
            for (int i = 0; p != null && i < p.length(); i++) {
                JSONObject o = p.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id", ""), kind = o.optString("kind", ""), film = o.optString("title", "");
                if (id.isEmpty() || shown.contains("|" + id + "|")) continue;
                if ("watch_invite".equals(kind)) {
                    out.put(new JSONObject().put("id", id).put("title", "A seat kept for you").put("body", film));
                } else if ("seat_answer".equals(kind)) {
                    String who = o.optString("viewer_name", "");
                    if (who.isEmpty()) continue;
                    out.put(new JSONObject().put("id", id).put("title", who + (o.optBoolean("going", false) ? " took the seat" : " passed on the seat")).put("body", film));
                }
            }
        } catch (Exception ignored) { }
        return out;
    }

    /** One notification per id, never the same id twice. False when it was shown before or could not be shown. */
    static boolean post(Context ctx, String id, String title, String body) {
        try {
            if (id == null || id.isEmpty() || title == null || title.isEmpty()) return false;
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String shown = p.getString(SHOWN, "|");
            if (shown.contains("|" + id + "|")) return false;
            String s = shown + id + "|";       // permission off: remember the id anyway, the alert in the app still shows it
            if (s.length() > 4000) s = "|" + s.substring(s.length() - 3000).replaceFirst("^[^|]*\\|", "");
            p.edit().putString(SHOWN, s).apply();
            NotificationManagerCompat nmc = NotificationManagerCompat.from(ctx);
            if (!nmc.areNotificationsEnabled()) return false;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = ctx.getSystemService(NotificationManager.class);
                if (nm != null && nm.getNotificationChannel(CHANNEL) == null)
                    nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Ready to open", NotificationManager.IMPORTANCE_DEFAULT));
            }
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (open == null) return false;
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(ctx, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            nmc.notify("alert-" + id, 0, new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_wire)
                .setContentTitle(title)
                .setContentText(body == null ? "" : body)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build());
            return true;
        } catch (SecurityException e) {
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean allowed(Context ctx) {
        try { return NotificationManagerCompat.from(ctx).areNotificationsEnabled(); } catch (Exception e) { return false; }
    }

    // ---------- booked Watch reminders, kept on the phone's own clock ----------

    private static final String PLANNED = "planned";
    static final String ACTION_FIRE = "app.scenapse.android.ALERT";

    private static PendingIntent alarm(Context ctx, String id, String title, String body, int flags) {
        Intent i = new Intent(ctx, AlertReceiver.class).setAction(ACTION_FIRE).setData(Uri.parse("scenapse://alert/" + Uri.encode(id)));
        if (title != null) i.putExtra("id", id).putExtra("title", title).putExtra("body", body == null ? "" : body);
        return PendingIntent.getBroadcast(ctx, 0, i, PendingIntent.FLAG_IMMUTABLE | flags);
    }

    /**
     * The whole list of reminders [{id, title, body, atMs}], replacing the list before it: an alarm that is no longer
     * in the list is called off. The phone may deliver one a few minutes late while it sleeps (no exact-alarm
     * permission is asked for). Returns how many are set.
     */
    static int schedule(Context ctx, JSONArray alerts) {
        int set = 0;
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return 0;
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray old = new JSONArray(p.getString(PLANNED, "[]"));
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.optJSONObject(i);
                if (o == null) continue;
                PendingIntent pi = alarm(ctx, o.optString("id"), null, null, PendingIntent.FLAG_NO_CREATE);
                if (pi != null) { am.cancel(pi); pi.cancel(); }
            }
            JSONArray keep = new JSONArray();
            long now = System.currentTimeMillis();
            for (int i = 0; alerts != null && i < alerts.length() && set < 40; i++) {
                JSONObject o = alerts.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id", ""), title = o.optString("title", "");
                long at = o.optLong("atMs", 0);
                if (id.isEmpty() || title.isEmpty() || at <= now) continue;
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(ctx, id, title, o.optString("body", ""), PendingIntent.FLAG_UPDATE_CURRENT));
                keep.put(new JSONObject().put("id", id).put("title", title).put("body", o.optString("body", "")).put("atMs", at));
                set++;
            }
            p.edit().putString(PLANNED, keep.toString()).apply();
        } catch (Exception ignored) { }
        return set;
    }

    /** After the phone restarts its alarms are gone: set the stored ones again. */
    static void reschedule(Context ctx) {
        try {
            schedule(ctx, new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PLANNED, "[]")));
        } catch (Exception ignored) { }
    }
}
