package app.scenapse.android;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/**
 * Where Firebase Cloud Messaging reaches Scenapse (Push.java). A message is only a wake: it carries nothing to
 * show, so nothing in it is read. The app asks the Scenapse server what is new and posts that.
 */
public class PushService extends FirebaseMessagingService {
    @Override
    public void onMessageReceived(RemoteMessage message) {
        Push.wake(getApplicationContext());
    }

    /** Firebase replaced this install's address: the server gets the new one at once. */
    @Override
    public void onNewToken(String address) {
        Push.give(getApplicationContext(), address, true);
    }
}
