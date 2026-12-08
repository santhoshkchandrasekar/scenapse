package app.scenapse.android.wear;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import com.google.android.gms.wearable.MessageEvent;
import com.google.android.gms.wearable.WearableListenerService;

/** The phone says when a Watch starts and ends. */
public class PhoneListener extends WearableListenerService {

    @Override
    public void onMessageReceived(MessageEvent e) {
        if ("/wire/stop".equals(e.getPath())) { WatchRecorder.stop(this); return; }
        if ("/wire/ack".equals(e.getPath())) {
            // the phone has this chunk on its disk: the watch may delete its copy
            WatchRecorder.acked(this, new String(e.getData(), java.nio.charset.StandardCharsets.UTF_8));
            return;
        }
        if (!"/wire/start".equals(e.getPath())) return;
        // the phone adds "pulse=0" when the viewer declined pulse: the watch then records motion only
        boolean pulse = !new String(e.getData(), java.nio.charset.StandardCharsets.UTF_8).contains("pulse=0");
        WatchRecorder.setPulse(this, pulse);
        WatchRecorder.heard();
        if (WatchRecorder.on) return;   // the phone repeats start every 30 s as a heartbeat
        try {
            // Allowed when the user has granted background body-sensor access; otherwise Android refuses
            // to start a health service from the background, so ask for one tap on the watch instead.
            WatchRecorder.start(this);
        } catch (Exception refused) {
            askForTap(this);
        }
    }

    static void askForTap(android.content.Context c) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm.getNotificationChannel("ask") == null)
                nm.createNotificationChannel(new NotificationChannel("ask", "Start on the watch", NotificationManager.IMPORTANCE_HIGH));
            PendingIntent open = PendingIntent.getActivity(c, 0,
                new Intent(c, WireActivity.class).putExtra("autostart", true), PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(c, "ask")
                .setSmallIcon(R.drawable.ic_wire)
                .setContentTitle("Your phone is WIREd")
                .setContentText("Tap to add your pulse")
                .setAutoCancel(true)
                .setContentIntent(open)
                .build();
            nm.notify(2, n);
    }
}
