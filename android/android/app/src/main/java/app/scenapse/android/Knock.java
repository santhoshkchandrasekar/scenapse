package app.scenapse.android;

import java.util.Locale;

/**
 * The double tap on the pocket that starts a Watch (decided Dec 7 2026).
 *
 * Fed one accelerometer sample at a time: v = | |a| - g |, in m/s². A tap through cloth is a short,
 * sharp spike; sitting down, walking or settling into a chair is a long, rolling one. So:
 *   - listen only after the phone has been quiet for SETTLE_MS (a pocket that is still moving is not ready),
 *   - a spike is v above THR for at most MAX_SPIKE_MS; anything longer is movement and resets,
 *   - two spikes GAP_MIN_MS to GAP_MAX_MS apart (start to start),
 *   - then nothing for CONFIRM_MS (a third spike means steps or a fumble, not a double tap).
 *
 * Every number here is a first guess. Each spike is logged with its peak, length, gap and the decision,
 * so the thresholds can be tuned on a real phone (Santhosh's Samsung first). Plain Java: unit-tested off device.
 */
final class Knock {
    interface Log { void line(long ms, String event, double peak, long durMs, long gapMs, String decision); }

    double thr = 2.5;          // m/s² above gravity
    double quiet = 0.8;        // below this the pocket counts as still
    long maxSpikeMs = 80;
    long gapMinMs = 150, gapMaxMs = 600;
    long settleMs = 1000;
    long confirmMs = 700;      // longer than the widest gap, so a steady rhythm (steps) shows its third beat
    long refractoryMs = 100;   // ringing right after a tap is part of that tap

    /** false = the proximity sensor says the phone is out in the open (not in a pocket). null = unknown. */
    Boolean covered;

    private final Log log;
    private long lastLoud = Long.MIN_VALUE / 2;   // last time the pocket was not still (outside a counted spike)
    private long spikeStart = -1, spikeLast;      // the spike in progress
    private double spikePeak;
    private long first = -1, second = -1;         // starts of the counted spikes
    private long firstEnd = -1;
    private long lastSpikeEnd = Long.MIN_VALUE / 2;
    private long started = -1;

    Knock(Log log) { this.log = log; }

    void reset(long ms) { first = second = -1; spikeStart = -1; lastLoud = ms; started = ms; }

    /** @return true exactly once per accepted double tap. */
    boolean feed(long ms, double v) {
        if (started < 0) { started = ms; lastLoud = ms; }
        // a pair waiting for its quiet confirmation
        if (second >= 0 && spikeStart < 0 && v < thr && ms - second >= confirmMs) {
            long gap = second - first;
            first = second = -1;
            if (covered != null && !covered) { log.line(ms, "pair", 0, 0, gap, "prox-far"); return false; }
            log.line(ms, "pair", 0, 0, gap, "hit");
            lastLoud = ms;
            return true;
        }
        if (v >= thr) {
            if (spikeStart < 0) {
                if (ms - lastSpikeEnd < refractoryMs) { spikeLast = ms; return false; } // ringing
                spikeStart = ms; spikePeak = v;
            }
            spikeLast = ms;
            if (v > spikePeak) spikePeak = v;
            if (ms - spikeStart > maxSpikeMs) {          // too long: movement, not a tap
                log.line(ms, "spike", spikePeak, ms - spikeStart, -1, "long");
                spikeStart = -1; first = second = -1; lastLoud = ms; lastSpikeEnd = ms;
                skipLong = true;
            }
            return false;
        }
        if (skipLong) {                                    // wait for the long movement to calm down
            if (v < quiet) skipLong = false; else { lastLoud = ms; return false; }
        }
        if (spikeStart >= 0 && v < thr) {                  // a spike just ended
            long dur = Math.max(spikeLast - spikeStart, 1);
            long st = spikeStart;
            double pk = spikePeak;
            spikeStart = -1;
            lastSpikeEnd = ms;
            if (first < 0) {
                if (st - lastLoud < settleMs) { log.line(st, "spike", pk, dur, -1, "unsettled"); lastLoud = ms; return false; }
                first = st; firstEnd = ms;
                log.line(st, "spike", pk, dur, -1, "first");
            } else if (second < 0) {
                long gap = st - first;
                if (gap < gapMinMs) { log.line(st, "spike", pk, dur, gap, "too-close"); first = -1; lastLoud = ms; }
                else if (gap > gapMaxMs) { log.line(st, "spike", pk, dur, gap, "too-far"); first = -1; lastLoud = ms; }
                else { second = st; log.line(st, "spike", pk, dur, gap, "second"); }
            } else {
                log.line(st, "spike", pk, dur, st - second, "triple");
                first = second = -1; lastLoud = ms;
            }
            return false;
        }
        if (v >= quiet) {
            // between taps the pocket may ring a little; only count it as movement when no tap is in flight
            if (first < 0) lastLoud = ms;
            else if (ms - lastSpikeEnd > refractoryMs && second < 0 && ms - first > gapMaxMs) { first = -1; lastLoud = ms; }
        }
        if (first >= 0 && second < 0 && ms - first > gapMaxMs) first = -1;   // a lone tap times out
        return false;
    }

    private boolean skipLong;

    static String fmt(long ms, String event, double peak, long dur, long gap, String decision, Boolean covered) {
        return String.format(Locale.US, "%d,%s,%.2f,%d,%d,%s,%s", ms, event, peak, dur, gap, decision,
            covered == null ? "" : (covered ? "near" : "far"));
    }
}
