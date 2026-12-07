package app.scenapse.android;

import java.util.ArrayList;
import java.util.List;

/** Bluetooth SIG Heart Rate Measurement (0x2A37) parser. Pure Java so it can be unit-tested. */
final class HrParse {
    private HrParse() {}

    /** Returns {bpm, contact} where contact = 0 unsupported, 1 supported but no contact, 2 in contact. */
    static int[] bpm(byte[] v) {
        if (v == null || v.length < 2) return new int[] { 0, 0 };
        int flags = v[0] & 0xFF;
        boolean u16 = (flags & 0x01) != 0;
        int bpm = u16 ? ((v[1] & 0xFF) | ((v[2] & 0xFF) << 8)) : (v[1] & 0xFF);
        int contactBits = (flags >> 1) & 0x03; // bit1 = detected, bit2 = supported
        int contact = (contactBits & 0x02) == 0 ? 0 : ((contactBits & 0x01) != 0 ? 2 : 1);
        return new int[] { bpm, contact };
    }

    /** RR intervals in milliseconds (sent in 1/1024 s units), empty when the sensor does not send them. */
    static List<Integer> rrMs(byte[] v) {
        List<Integer> out = new ArrayList<>();
        if (v == null || v.length < 2) return out;
        int flags = v[0] & 0xFF;
        int i = 1 + (((flags & 0x01) != 0) ? 2 : 1);
        if ((flags & 0x08) != 0) i += 2;          // energy expended present
        if ((flags & 0x10) == 0) return out;      // no RR intervals
        while (i + 1 < v.length) {
            int raw = (v[i] & 0xFF) | ((v[i + 1] & 0xFF) << 8);
            out.add((int) Math.round(raw * 1000.0 / 1024.0));
            i += 2;
        }
        return out;
    }
}
