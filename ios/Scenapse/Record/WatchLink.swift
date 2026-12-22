import Foundation
import HealthKit
import WatchConnectivity

/// Phone side of the Scenapse Apple Watch app.
/// WIRE up on the phone launches the watch app straight into a workout session (HealthKit's
/// startWatchApp), which is what lets the watch read pulse every few seconds with the screen off.
/// The watch sends back 30 s CSV chunks as WatchConnectivity file transfers; they join the phone's
/// own chunk queue and go up as the "watch" stream.
final class WatchLink: NSObject, WCSessionDelegate {
    static let shared = WatchLink()

    private let health = HKHealthStore()
    private let lock = NSLock()
    private var lastPulse: Date = .distantPast

    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /// For the Ready to WIRE screen.
    var state: [String: Any] {
        guard WCSession.isSupported() else { return ["paired": false, "installed": false, "live": false] }
        let s = WCSession.default
        let ok = s.activationState == .activated
        lock.lock(); let live = Date().timeIntervalSince(lastPulse) < 30; lock.unlock()
        return ["paired": ok && s.isPaired, "installed": ok && s.isWatchAppInstalled, "reachable": s.isReachable, "live": live]
    }

    /// Asks once for the HealthKit access the watch workout needs. Calls back on the main queue.
    /// Heart rate is asked for only when the viewer agreed to pulse recording (consent before permission).
    func authorize(_ done: @escaping (Bool) -> Void) {
        guard HKHealthStore.isHealthDataAvailable() else { DispatchQueue.main.async { done(false) }; return }
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        let read: Set<HKObjectType> = Consent.pulse ? [HKQuantityType(.heartRate)] : []
        health.requestAuthorization(toShare: share, read: read) { ok, _ in
            DispatchQueue.main.async { done(ok) }
        }
    }

    private var askedHealth = false

    /// Shows the HealthKit sheet at most once per launch (iOS itself shows it only until it is answered).
    func authorizeOnce() {
        lock.lock(); let asked = askedHealth; askedHealth = true; lock.unlock()
        if !asked, Consent.pulse { authorize { _ in } }
    }

    func startWatch(take: String) {
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        guard s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
        let hr = Consent.pulse   // the watch reads pulse only with the viewer's pulse consent; otherwise wrist motion only
        let msg: [String: Any] = [WireLink.kind: WireLink.start, WireLink.take: take, WireLink.at: Date().timeIntervalSince1970,
                                  WireLink.hr: hr]
        try? s.updateApplicationContext([WireLink.kind: WireLink.state, WireLink.on: true, WireLink.take: take,
                                         WireLink.at: Date().timeIntervalSince1970, WireLink.hr: hr])
        if s.isReachable { s.sendMessage(msg, replyHandler: nil, errorHandler: nil) }
        let cfg = HKWorkoutConfiguration()
        cfg.activityType = .other
        cfg.locationType = .indoor
        authorize { _ in
            self.health.startWatchApp(with: cfg) { _, _ in }
        }
    }

    func stopWatch(take: String) {
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        guard s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
        try? s.updateApplicationContext([WireLink.kind: WireLink.state, WireLink.on: false, WireLink.take: take,
                                         WireLink.at: Date().timeIntervalSince1970])
        if s.isReachable {
            s.sendMessage([WireLink.kind: WireLink.stop, WireLink.take: take], replyHandler: nil, errorHandler: nil)
        }
    }

    // MARK: WCSessionDelegate

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}

    func sessionDidBecomeInactive(_ session: WCSession) {}

    func sessionDidDeactivate(_ session: WCSession) {
        session.activate()   // the viewer switched to another watch
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        handle(message)
    }

    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        handle(userInfo)
    }

    private func handle(_ m: [String: Any]) {
        guard let k = m[WireLink.kind] as? String else { return }
        if k == WireLink.pulse, let bpm = (m[WireLink.bpm] as? NSNumber)?.intValue, bpm > 0 {
            lock.lock(); lastPulse = Date(); lock.unlock()
            Recorder.shared.noteWatchPulse(bpm, version: m[WireLink.ver] as? String)
        }
    }

    /// A chunk from the watch. The file is deleted when this returns, so it is moved right here.
    func session(_ session: WCSession, didReceive file: WCSessionFile) {
        let m = file.metadata ?? [:]
        guard let suffix = m[WireLink.suffix] as? String,
              let idx = (m[WireLink.idx] as? NSNumber)?.intValue,
              let start = (m[WireLink.startMs] as? NSNumber)?.int64Value,
              let end = (m[WireLink.endMs] as? NSNumber)?.int64Value,
              let rows = (m[WireLink.rows] as? NSNumber)?.intValue else {
            Recorder.park(file.fileURL)   // the watch has let go of it: set it aside, never drop it
            return
        }
        lock.lock(); lastPulse = Date(); lock.unlock()
        Recorder.shared.acceptWatchChunk(file: file.fileURL, suffix: suffix, idx: idx, start: start, end: end, rows: rows)
    }
}
