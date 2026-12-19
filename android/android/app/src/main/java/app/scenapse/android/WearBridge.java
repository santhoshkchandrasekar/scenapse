package app.scenapse.android;

import android.content.Context;
import com.google.android.gms.wearable.MessageEvent;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;
import com.google.android.gms.wearable.WearableListenerService;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/**
 * Phone side of the Scenapse Wear OS app (Galaxy Watch, Pixel Watch and other Wear OS watches).
 * The phone tells the watch when a Watch starts and ends; the watch sends back 30 s CSV chunks
 * (pulse and wrist motion), which are queued with the phone's own chunks and uploaded as "watch".
 * Message format from the watch, path /wire/chunk:
 *   [int idx][long start][long end][int rows][short suffixLen][suffix bytes][csv bytes]
 * Wear OS messages are best effort with no retry (Android's own wording), so the phone answers each
 * chunk it has safely on disk with /wire/ack carrying the watch's file name, and only then does the
 * watch delete its copy. A chunk that is never acknowledged is sent again.
 */
public class WearBridge extends WearableListenerService {

    static final String PATH_START = "/wire/start";
    static final String PATH_STOP = "/wire/stop";
    static final String PATH_CHUNK = "/wire/chunk";
    static final String PATH_PULSE = "/wire/pulse";
    static final String PATH_ACK = "/wire/ack";

    /** Send start/stop to every connected watch. Does nothing when no Wear OS watch is paired. */
    static void tellWatch(Context ctx, String path, String take) {
        try {
            Wearable.getNodeClient(ctx).getConnectedNodes().addOnSuccessListener(nodes -> {
                for (Node n : nodes) Wearable.getMessageClient(ctx).sendMessage(n.getId(), path, take.getBytes(StandardCharsets.UTF_8));
            });
        } catch (Throwable ignored) {
            // no Google Play services or no watch: the phone records alone
        }
    }

    @Override
    public void onMessageReceived(MessageEvent e) {
        if (PATH_PULSE.equals(e.getPath())) {
            byte[] d = e.getData();
            if (d.length >= 4) RecorderService.noteWatchPulse(ByteBuffer.wrap(d).getInt());
            // watch apps built from Dec 13 2026 add their versionName after the pulse: [int bpm][utf-8 name] (docs/VERSIONS.md)
            if (d.length > 4 && d.length <= 44) RecorderService.noteWatchVersion(new String(d, 4, d.length - 4, StandardCharsets.UTF_8));
            return;
        }
        if (!PATH_CHUNK.equals(e.getPath())) return;
        try {
            ByteBuffer b = ByteBuffer.wrap(e.getData());
            int idx = b.getInt();
            long start = b.getLong();
            long end = b.getLong();
            int rows = b.getInt();
            byte[] sfx = new byte[b.getShort()];
            b.get(sfx);
            byte[] csv = new byte[b.remaining()];
            b.get(csv);
            String suffix = new String(sfx, StandardCharsets.UTF_8);
            if (!suffix.matches("-[a-z]{1,10}")) return;
            if (!new String(csv, 0, Math.min(9, csv.length), StandardCharsets.UTF_8).equals("epoch_ms,")) return;
            if (rows < 0 || start <= 0 || end < start) return;
            if (RecorderService.acceptWatchChunk(this, suffix, idx, csv, rows, start, end)) {
                // the watch's own file name: idx_suffix_start_end_rows.csv
                String name = String.format(java.util.Locale.US, "%05d_%s_%d_%d_%d.csv", idx, suffix, start, end, rows);
                Wearable.getMessageClient(this).sendMessage(e.getSourceNodeId(), PATH_ACK, name.getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {
            // a malformed message is dropped; the watch keeps any chunk it could not send and retries
        }
    }
}
