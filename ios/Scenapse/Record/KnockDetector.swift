import CoreHaptics
import CoreMotion
import AudioToolbox
import UIKit

/// The double tap in the pocket that starts a Watch (flows hand-off, Dec 7 2026; same JS contract as
/// the Android app).
///
/// The page first starts the recorder, then calls `armKnock({windowMs, watchId})` while the Watch
/// detected screen shows. The recorder's own 100 Hz motion stream feeds this detector, so no second
/// sensor stream runs. It only listens once the phone has been still for 1 s and, where the proximity
/// sensor works, is covered (in a pocket). A knock is a short spike in acceleration with gravity
/// removed: above 2.5 m/s² for under 80 ms. Two knocks 150 to 600 ms apart, then 700 ms of calm (longer than the widest gap, so a third knock or steady walking cancels it),
/// count as the double tap. Anything longer (sitting down, walking, the phone sliding into the pocket)
/// restarts the stillness clock instead.
///
/// On a hit: about 120 ms of vibration, the event "knock" to the page, and the app also POSTs /arm
/// itself (the server treats a second POST as the same tap).
///
/// The thresholds are first guesses. Every spike and decision goes into a CSV log (`knockLog`) so they
/// can be tuned from real pockets.
final class KnockDetector {
    static let shared = KnockDetector()

    // Thresholds (m/s², ms). Tune from the log.
    var threshold = 2.5
    var maxSpikeMs = 80
    var minGapMs = 150
    var maxGapMs = 600
    var settleMs = 1000
    var calmAfterMs = 700
    var stillLimit = 0.6           // below this the phone counts as still
    var bigMove = 6.0               // above this while not listening, the phone is moving: settle again

    private let kq = DispatchQueue(label: "knock")
    private let gate = NSLock()
    private var listening = false   // read on the motion queue without hopping, so a long film costs nothing

    // Everything below is touched only on `kq`.
    private var active = false
    private var onKnock: (([String: Any]) -> Void)?
    private var onEnd: ((String) -> Void)?
    private var deadline: TimeInterval = 0
    private var stillSince: TimeInterval = -1
    private var spikeStart: TimeInterval = -1
    private var spikePeak = 0.0
    private var spikes: [(t: TimeInterval, peak: Double, ms: Int)] = []
    private var pendingFire: TimeInterval = -1
    private var rows: [String] = []
    private var recent: [String] = []
    private var bootToEpochMs: Int64 = 0
    private var needsCover = false
    private var covered = false     // mirrored from the main thread by the proximity notification

    init() {
        NotificationCenter.default.addObserver(forName: UIDevice.proximityStateDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            let c = MainActor.assumeIsolated { UIDevice.current.proximityState }
            self?.kq.async { self?.covered = c }
        }
    }

    // MARK: - control (main thread)

    /// Start listening for `windowMs`. `onKnock` gets the result once; `onEnd` gets "timeout" or "stopped".
    @MainActor
    func arm(windowMs: Int, onKnock: @escaping ([String: Any]) -> Void, onEnd: @escaping (String) -> Void) -> String? {
        guard Recorder.shared.snapshot.on else { return "Start the recorder first." }
        let device = UIDevice.current
        // Proximity tells us the phone is in a pocket, and turns the screen off there. If an earlier
        // Watch showed proximity misbehaves on this iPhone (ScreenKeeper turned it off), stillness alone is used.
        if !UserDefaults.standard.bool(forKey: "proximityOff") { device.isProximityMonitoringEnabled = true }
        let cover = device.isProximityMonitoringEnabled
        let isCovered = device.proximityState
        // The phone must not lock in the pocket while it waits for the tap.
        UIApplication.shared.isIdleTimerDisabled = true
        Haptic.shared.prepare()
        let now = ProcessInfo.processInfo.systemUptime
        let offset = WireCSV.nowMs() - Int64(now * 1000)
        let window = Double(max(5_000, windowMs)) / 1000
        kq.async { [self] in
            if self.active { self.onEnd?("stopped") }
            self.onKnock = onKnock; self.onEnd = onEnd
            self.deadline = now + window
            self.stillSince = -1; self.spikeStart = -1; self.spikes = []; self.pendingFire = -1
            self.bootToEpochMs = offset; self.needsCover = cover; self.covered = isCovered
            self.active = true
            self.gate.lock(); self.listening = true; self.gate.unlock()
            self.note(now, "armed", 0, 0, 0, "window \(Int(window)) s")
        }
        return nil
    }

    @MainActor
    func disarm() {
        kq.async { [self] in
            guard self.active else { return }
            self.note(ProcessInfo.processInfo.systemUptime, "disarmed", 0, 0, 0, "")
            self.end("stopped")
        }
    }

    /// Called from the recorder's motion queue for every 100 Hz sample.
    func feed(_ m: CMDeviceMotion) {
        gate.lock(); let on = listening; gate.unlock()
        guard on else { return }
        kq.async { [self] in if self.active { self.sample(m) } }
    }

    /// The tuning log as CSV text.
    func logText() -> String {
        kq.sync { "t_ms,event,peak,dur_ms,gap_ms,decision,prox\n" + rows.joined(separator: "\n") + (rows.isEmpty ? "" : "\n") }
    }

    /// The last 8 spikes, for status().
    func recentPeaks() -> [String] { kq.sync { recent } }

    // MARK: - detection (on kq)

    private func sample(_ m: CMDeviceMotion) {
        let t = m.timestamp
        if t > deadline { note(t, "timeout", 0, 0, 0, ""); end("timeout"); return }
        if stillSince < 0 { stillSince = t }
        let u = m.userAcceleration
        let a = (u.x * u.x + u.y * u.y + u.z * u.z).squareRoot() * WireCSV.g   // m/s², gravity removed

        if spikeStart >= 0 {
            spikePeak = max(spikePeak, a)
            let ms = Int(((t - spikeStart) * 1000).rounded())
            if a < threshold * 0.5 {                                   // the spike has ended
                if ms <= maxSpikeMs {
                    knock(at: spikeStart, peak: spikePeak, ms: ms)
                } else {
                    note(spikeStart, "spike", spikePeak, ms, 0, "too long, settle again")
                    settleAgain(t)
                }
                spikeStart = -1
            } else if ms > maxSpikeMs * 3 {
                note(spikeStart, "spike", spikePeak, ms, 0, "a shove, settle again")
                settleAgain(t)
                spikeStart = -1
            }
            return
        }

        if pendingFire >= 0 && t >= pendingFire { fire(t); return }

        if a >= threshold {
            if let why = notReady(t) {
                if a > bigMove { note(t, "move", a, 0, 0, why + ", settle again") }
                settleAgain(t)
                return
            }
            spikeStart = t; spikePeak = a
            return
        }
        // A lone knock with no partner in time is forgotten.
        if pendingFire < 0, let f = spikes.first, (t - f.t) * 1000 > Double(maxGapMs) { spikes = [] }
        // Small movement before any knock means the phone has not settled yet.
        if a > stillLimit && spikes.isEmpty && pendingFire < 0 { stillSince = t }
    }

    private func notReady(_ t: TimeInterval) -> String? {
        if (t - stillSince) * 1000 < Double(settleMs) { return "not settled" }
        if needsCover && !covered { return "not covered" }
        return nil
    }

    private func knock(at t: TimeInterval, peak: Double, ms: Int) {
        if pendingFire >= 0 {                                          // a third knock: not a double tap
            note(t, "knock", peak, ms, 0, "third knock, start over")
            settleAgain(t); return
        }
        if let first = spikes.first {
            let gap = Int(((t - first.t) * 1000).rounded())
            if gap >= minGapMs && gap <= maxGapMs {
                spikes.append((t, peak, ms))
                pendingFire = t + Double(calmAfterMs) / 1000
                note(t, "knock", peak, ms, gap, "second, wait for calm")
                return
            }
            note(t, "knock", peak, ms, gap, gap < minGapMs ? "too close, start over" : "too far apart, start over")
            spikes = []
        } else {
            note(t, "knock", peak, ms, 0, "first")
        }
        spikes.append((t, peak, ms))
    }

    private func settleAgain(_ t: TimeInterval) {
        stillSince = t; spikes = []; pendingFire = -1
    }

    private func fire(_ t: TimeInterval) {
        guard spikes.count == 2 else { pendingFire = -1; spikes = []; return }
        let gap = Int(((spikes[1].t - spikes[0].t) * 1000).rounded())
        note(t, "double", 0, 0, gap, "WIRE up")
        let peaks: [[String: Any]] = spikes.map {
            ["ms": bootToEpochMs + Int64($0.t * 1000), "peak": ($0.peak * 100).rounded() / 100, "durMs": $0.ms]
        }
        let k = onKnock
        onKnock = nil
        Haptic.shared.buzz()
        k?(["peaks": peaks, "how": "knock", "gapMs": gap])
        end(nil)
    }

    private func end(_ reason: String?) {
        let e = onEnd
        active = false; onKnock = nil; onEnd = nil
        gate.lock(); listening = false; gate.unlock()
        if let r = reason { e?(r) }
        guard reason != nil else { return }     // a hit: the black screen takes over proximity and the idle timer
        Task { @MainActor in
            // While recording, the black screen owns proximity and the idle timer; otherwise give them back.
            if !AppModel.shared.recording {
                UIDevice.current.isProximityMonitoringEnabled = false
                UIApplication.shared.isIdleTimerDisabled = false
            }
        }
    }

    private func note(_ t: TimeInterval, _ event: String, _ peak: Double, _ ms: Int, _ gap: Int, _ decision: String) {
        let at = bootToEpochMs + Int64(t * 1000)
        let p = peak > 0 ? String(format: "%.2f", locale: Locale(identifier: "en_US_POSIX"), peak) : ""
        rows.append("\(at),\(event),\(p),\(ms > 0 ? String(ms) : ""),\(gap > 0 ? String(gap) : ""),\(decision.replacingOccurrences(of: ",", with: ";")),\(covered ? 1 : 0)")
        if rows.count > 2000 { rows.removeFirst(rows.count - 2000) }
        if event == "knock" || event == "spike" {
            recent.append("\(p) m/s² \(ms) ms \(decision)")
            if recent.count > 8 { recent.removeFirst(recent.count - 8) }
        }
    }
}

/// About 120 ms of strong vibration, felt through a pocket. Core Haptics where the iPhone has it,
/// the system vibration otherwise.
final class Haptic {
    static let shared = Haptic()
    private var engine: CHHapticEngine?
    private let q = DispatchQueue(label: "haptic")

    func prepare() {
        q.async { [self] in
            guard CHHapticEngine.capabilitiesForHardware().supportsHaptics, self.engine == nil else { return }
            self.engine = try? CHHapticEngine()
            self.engine?.isAutoShutdownEnabled = true
            try? self.engine?.start()
        }
    }

    func buzz() {
        q.async { [self] in
            if let engine = self.engine {
                let ev = CHHapticEvent(eventType: .hapticContinuous,
                                       parameters: [CHHapticEventParameter(parameterID: .hapticIntensity, value: 1),
                                                    CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.6)],
                                       relativeTime: 0, duration: 0.12)
                do {
                    try engine.start()
                    let player = try engine.makePlayer(with: CHHapticPattern(events: [ev], parameters: []))
                    try player.start(atTime: CHHapticTimeImmediate)
                    return
                } catch { }
            }
            AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
        }
    }
}
