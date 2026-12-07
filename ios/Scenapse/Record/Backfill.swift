import Foundation
import CoreMotion

/// Fills holes left by time off screen with what the system recorded by itself.
///
/// CMSensorRecorder asks iOS to keep accelerometer readings (50 Hz) for a while whether or not the
/// app is running. At WIRE up the recorder asks for 5 hours. If the app then spends time off screen
/// (a call, the power button, another app) with nothing keeping it awake, the hole is noted here,
/// and afterwards the system's readings for exactly that span are fetched and saved as chunks of
/// their own: take + "-bk", phone stream, motion columns with the gyroscope columns left empty.
/// The system hands the readings over with a delay of a few minutes, so a hole is asked for again
/// (20 s after coming back, at the end of the Watch, 4 minutes later, and at the next launch) until
/// it has been filled or is 3 days old, which is as long as iOS keeps the readings.
///
/// Not every iPhone supports it (isAccelerometerRecordingAvailable says), and the viewer has to
/// allow Motion & Fitness. Where it is missing, nothing here does anything.
enum Backfill {
    private static let q = DispatchQueue(label: "app.scenapse.backfill", qos: .utility)
    private static let key = "backfillHoles"       // [[take, fromMs, toMs]] as strings
    private static let idxKey = "backfillIdx"

    static var available: Bool { CMSensorRecorder.isAccelerometerRecordingAvailable() }

    /// Ask iOS to keep accelerometer readings for this long (the system allows up to 12 hours).
    static func arm(seconds: TimeInterval) {
        guard available else { return }
        q.async { CMSensorRecorder().recordAccelerometer(forDuration: seconds) }
    }

    /// A hole in the live recording, to be filled later.
    static func note(take: String, fromMs: Int64, toMs: Int64) {
        guard available, toMs - fromMs > 2000 else { return }
        q.async {
            var holes = UserDefaults.standard.array(forKey: key) as? [[String]] ?? []
            holes.append([take, String(fromMs), String(toMs)])
            UserDefaults.standard.set(holes, forKey: key)
        }
    }

    /// Try to fill every noted hole. `done` gets the number of readings saved (on a background queue).
    static func run(watchId: Int64, done: @escaping (Int) -> Void) {
        guard available else { done(0); return }
        q.async {
            let holes = UserDefaults.standard.array(forKey: key) as? [[String]] ?? []
            if holes.isEmpty { done(0); return }
            var left: [[String]] = []
            var saved = 0
            let now = WireCSV.nowMs()
            for h in holes {
                guard h.count == 3, let from = Int64(h[1]), let to = Int64(h[2]) else { continue }
                if now - to > 3 * 24 * 3600 * 1000 { continue }   // iOS has let go of the readings by now
                let n = fill(take: h[0], fromMs: from, toMs: to, watchId: watchId)
                if n > 0 {
                    saved += n
                    HealthLog.shared.add("backfill", "\(n) rows for \(to - from) ms off screen")
                } else {
                    left.append(h)   // not handed over yet: ask again later
                }
            }
            UserDefaults.standard.set(left, forKey: key)
            done(saved)
        }
    }

    /// Fetches one hole and writes it as chunks of at most 30 s. Returns the number of readings saved.
    private static func fill(take: String, fromMs: Int64, toMs: Int64, watchId: Int64) -> Int {
        let from = Date(timeIntervalSince1970: Double(fromMs) / 1000)
        let to = Date(timeIntervalSince1970: Double(toMs) / 1000)
        guard let list = CMSensorRecorder().accelerometerData(from: from, to: to) else { return 0 }
        let g = WireCSV.g
        var body = ""
        var rows = 0
        var start: Int64 = -1
        var end: Int64 = -1
        var total = 0

        func flush() {
            guard rows > 0, let data = (WireCSV.motionHeader + body).data(using: .utf8) else { return }
            let idx = UserDefaults.standard.integer(forKey: idxKey)
            UserDefaults.standard.set(idx + 1, forKey: idxKey)   // one counter for all backfill chunks: never reused
            let name = ChunkStore.Name(take: take + "-bk", idx: idx, start: start, end: end, rows: rows,
                                       watchId: watchId, source: "phone", seq: ChunkStore.nextSeq("phone"))
            if ChunkStore.write(data, name: name) { total += rows }
            body = ""
            rows = 0
            start = -1
        }

        for item in list {
            guard let d = item as? CMRecordedAccelerometerData else { continue }
            let ms = Int64((d.startDate.timeIntervalSince1970 * 1000).rounded())
            if ms < fromMs || ms > toMs { continue }
            if start < 0 { start = ms }
            end = ms
            // Android sign convention, m/s² (as in the live stream); no linear acceleration or rotation here
            let a = d.acceleration
            body += "\(ms)," + WireCSV.f3(-a.x * g) + "," + WireCSV.f3(-a.y * g) + "," + WireCSV.f3(-a.z * g) + ",,,,,,\n"
            rows += 1
            if end - start >= 30_000 { flush() }
        }
        flush()
        return total
    }
}

/// CMSensorDataList can only be walked with fast enumeration; this lets Swift's for-in do it.
extension CMSensorDataList: Sequence {
    public typealias Iterator = NSFastEnumerationIterator
    public func makeIterator() -> NSFastEnumerationIterator { NSFastEnumerationIterator(self) }
}
