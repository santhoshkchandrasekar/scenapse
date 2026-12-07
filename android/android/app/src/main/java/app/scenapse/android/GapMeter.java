package app.scenapse.android;

/**
 * Counts holes in a sensor stream from the readings' own timestamps. A hole is a step between two
 * readings longer than gapMs (default 250 ms: 25 readings missing at 100 Hz). Used to prove, on the
 * phone and after the film, that a Watch has no silent gaps. Plain Java: unit-tested off device.
 */
final class GapMeter {
    final long gapMs;
    private long first = -1, last = -1, n;
    private int gaps, backSteps;
    private long totalMs, maxMs;

    GapMeter(long gapMs) { this.gapMs = gapMs; }

    /** @return the length of the hole that just closed (ms), or 0. */
    synchronized long feed(long ms) {
        long hole = 0;
        if (last >= 0) {
            long d = ms - last;
            if (d > gapMs) { gaps++; totalMs += d; if (d > maxMs) maxMs = d; hole = d; }
            else if (d < -1000) backSteps++;   // the clock under the readings stepped back
        } else first = ms;
        last = ms;
        n++;
        return hole;
    }

    synchronized int gaps() { return gaps; }
    synchronized long totalMs() { return totalMs; }
    synchronized long maxMs() { return maxMs; }
    synchronized int backSteps() { return backSteps; }
    synchronized long count() { return n; }

    /** Readings per second over the time that was really recorded (holes left out). */
    synchronized double hz() {
        long span = last - first - totalMs;
        return n < 2 || span <= 0 ? 0 : (n - 1) * 1000.0 / span;
    }
}
