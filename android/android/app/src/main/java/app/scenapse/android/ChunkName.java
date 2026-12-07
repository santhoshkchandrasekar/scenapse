package app.scenapse.android;

import java.util.Locale;

/**
 * The name of a chunk file on the phone. It carries everything the upload needs, so a chunk can be
 * sent after any restart without another record of it:
 *   take+suffix _ idx _ startMs _ endMs _ rows _ watchId _ source _ seq .csv
 * Older files have 6 or 7 fields (no source, no seq). Plain Java: unit-tested off device.
 */
final class ChunkName {
    final String take;      // includes the stream suffix, e.g. "mb1x2ya1b2c3-hr"
    final int idx;
    final long start, end;
    final int rows;
    final long wid;         // -1 = none: the server places the chunk by time
    final String source;    // phone | watch | earbuds
    final long seq;         // 0 = none (sent as a v0 upload)

    ChunkName(String take, int idx, long start, long end, int rows, long wid, String source, long seq) {
        this.take = take; this.idx = idx; this.start = start; this.end = end;
        this.rows = rows; this.wid = wid; this.source = source; this.seq = seq;
    }

    String fileName() {
        return String.format(Locale.US, "%s_%05d_%d_%d_%d_%d_%s_%d.csv", take, idx, start, end, rows, wid, source, seq);
    }

    /** @return null when the name is not one of ours. Never throws. */
    static ChunkName parse(String fileName) {
        if (fileName == null || !fileName.endsWith(".csv")) return null;
        String[] p = fileName.substring(0, fileName.length() - 4).split("_", -1);
        if (p.length < 6 || p.length > 8) return null;
        try {
            if (p[0].isEmpty() || !p[0].matches("[A-Za-z0-9-]+")) return null;
            int idx = Integer.parseInt(p[1]);
            long start = Long.parseLong(p[2]), end = Long.parseLong(p[3]);
            int rows = Integer.parseInt(p[4]);
            long wid = Long.parseLong(p[5]);
            String source = p.length >= 7 ? p[6] : "phone";
            long seq = p.length == 8 ? Long.parseLong(p[7]) : 0;
            if (idx < 0 || rows < 0 || !source.matches("[a-z]{1,12}")) return null;
            return new ChunkName(p[0], idx, start, end, rows, wid, source, seq);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
