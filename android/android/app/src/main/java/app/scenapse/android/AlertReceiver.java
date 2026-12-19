package app.scenapse.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * A booked Watch reminder whose time has come (Alerts.schedule), and the phone's restart, after which the stored
 * reminders are set again. Posts through Alerts.post, so an id is never shown twice.
 */
public class AlertReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) { Alerts.reschedule(ctx); return; }
        if (!Alerts.ACTION_FIRE.equals(action)) return;
        Alerts.post(ctx, intent.getStringExtra("id"), intent.getStringExtra("title"), intent.getStringExtra("body"));
    }
}
