import Foundation

/// Words the iPhone app and the watch app use with each other (WatchConnectivity).
/// This file is compiled into both targets.
enum WireLink {
    static let kind = "k"
    static let start = "start"   // phone -> watch: a Watch began (take)
    static let stop = "stop"     // phone -> watch: the Watch ended
    static let pulse = "pulse"   // watch -> phone: latest pulse, about every 10 s (bpm)
    static let state = "state"   // watch -> phone: the watch started or stopped recording (on)
    static let take = "take"
    static let bpm = "bpm"
    static let ver = "v"         // watch -> phone, with each pulse: the watch app's own "1.0 (build)" (docs/VERSIONS.md)
    static let on = "on"
    static let at = "at"
    static let hr = "hr"         // phone -> watch, with start/state: may the watch read pulse (the viewer's pulse consent)
    // metadata sent with each chunk file from the watch
    static let suffix = "suffix" // "-whr" (pulse) or "-wrist" (wrist motion)
    static let idx = "idx"
    static let startMs = "startMs"
    static let endMs = "endMs"
    static let rows = "rows"
}

/// CSV columns. Identical to the Android app and the web recorder, so the backend and the
/// body engine read every phone the same way.
enum WireCSV {
    static let motionHeader = "epoch_ms,ax,ay,az,gx,gy,gz,rot_alpha,rot_beta,rot_gamma\n"
    static let hrHeader = "epoch_ms,hr_bpm,rr_ms,sensor_contact\n"
    static let headHeader = "epoch_ms,rot_x,rot_y,rot_z,vel_x,vel_y,vel_z,discontinuity\n"
    static let wristHeader = "epoch_ms,ax,ay,az\n"

    /// Standard gravity. Core Motion reports in g; Android and the web report m/s².
    static let g = 9.80665

    private static let posix = Locale(identifier: "en_US_POSIX")

    /// Three decimals, always with a dot.
    static func f3(_ v: Double) -> String {
        if !v.isFinite { return "" }
        return String(format: "%.3f", locale: posix, v)
    }

    private static let anchorLock = NSLock()
    private static var anchor = 0.0          // wall-clock seconds at boot, as last measured
    private static var reanchors = 0

    /// How many times the clock under the readings had to be measured again (the device slept, or
    /// the wall clock was corrected). For the recording diary.
    static var reanchorCount: Int {
        anchorLock.lock(); defer { anchorLock.unlock() }
        return reanchors
    }

    /// Wall-clock milliseconds for a Core Motion timestamp (seconds since boot).
    /// The boot-to-wall-clock offset is measured once and reused, so readings 10 ms apart stay
    /// exactly 10 ms apart. Core Motion's clock stops while the device sleeps, so when the measured
    /// offset has moved by more than half a second (a sleep, or a wall-clock correction) it is
    /// measured again.
    static func epochMs(sinceBoot t: TimeInterval) -> Int64 {
        let live = Date().timeIntervalSince1970 - ProcessInfo.processInfo.systemUptime
        anchorLock.lock()
        if anchor == 0 {
            anchor = live
        } else if abs(live - anchor) > 0.5 {
            anchor = live
            reanchors += 1
        }
        let a = anchor
        anchorLock.unlock()
        return Int64(((t + a) * 1000).rounded())
    }

    static func nowMs() -> Int64 { Int64((Date().timeIntervalSince1970 * 1000).rounded()) }
}

/// One growing CSV stream that becomes a chunk file every 30 s. Not thread safe: use it on one queue.
final class CSVStream {
    let source: String   // phone | watch | earbuds (the backend's stream names)
    let suffix: String   // "" for phone motion, "-hr", "-head" ...
    let header: String
    private(set) var body = ""
    private(set) var start: Int64 = -1
    private(set) var end: Int64 = -1
    private(set) var rows = 0
    var idx = 0

    init(source: String, suffix: String, header: String) {
        self.source = source
        self.suffix = suffix
        self.header = header
        body.reserveCapacity(1 << 18)
    }

    func row(_ ms: Int64, _ rest: String) {
        if start < 0 { start = ms }
        end = ms
        body += String(ms)
        body += ","
        body += rest
        body += "\n"
        rows += 1
    }

    func reset() {
        body = ""
        body.reserveCapacity(1 << 18)
        start = -1
        end = -1
        rows = 0
    }
}
