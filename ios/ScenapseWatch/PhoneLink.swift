import Foundation
import WatchConnectivity

/// Watch side of WatchConnectivity: start and stop from the iPhone, pulse and chunks back to it.
final class PhoneLink: NSObject, WCSessionDelegate {
    static let shared = PhoneLink()

    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /// "1.0 (2026121306)": this watch app's own version, sent with each pulse so the server keeps which build recorded.
    private static let version: String = {
        let info = Bundle.main.infoDictionary ?? [:]
        return "\(info["CFBundleShortVersionString"] as? String ?? "?") (\(info["CFBundleVersion"] as? String ?? "?"))"
    }()

    func sendPulse(_ bpm: Int) {
        let s = WCSession.default
        guard s.activationState == .activated, s.isReachable else { return }
        s.sendMessage([WireLink.kind: WireLink.pulse, WireLink.bpm: bpm, WireLink.ver: Self.version], replyHandler: nil, errorHandler: nil)
    }

    func sendState(_ on: Bool) {
        let s = WCSession.default
        guard s.activationState == .activated else { return }
        let m: [String: Any] = [WireLink.kind: WireLink.state, WireLink.on: on, WireLink.at: Date().timeIntervalSince1970]
        if s.isReachable { s.sendMessage(m, replyHandler: nil, errorHandler: nil) }
    }

    // MARK: WCSessionDelegate

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        DispatchQueue.main.async {
            WorkoutRecorder.shared.sendPending()   // anything left from an earlier Watch
            self.handle(session.receivedApplicationContext)
        }
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        DispatchQueue.main.async { self.handle(message) }
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        DispatchQueue.main.async { self.handle(applicationContext) }
    }

    func session(_ session: WCSession, didFinish fileTransfer: WCSessionFileTransfer, error: Error?) {
        if error == nil { try? FileManager.default.removeItem(at: fileTransfer.file.fileURL) }
    }

    /// Main queue. Old messages are ignored: a start or stop counts only within 2 minutes of being sent.
    private func handle(_ m: [String: Any]) {
        guard let k = m[WireLink.kind] as? String else { return }
        let at = (m[WireLink.at] as? NSNumber)?.doubleValue ?? Date().timeIntervalSince1970
        let fresh = abs(Date().timeIntervalSince1970 - at) < 120
        let rec = WorkoutRecorder.shared
        if let hr = m[WireLink.hr] as? Bool { WorkoutRecorder.pulseAllowed = hr }
        switch k {
        case WireLink.start:
            if fresh { rec.start() }
        case WireLink.stop:
            rec.stop()
        case WireLink.state:
            let on = (m[WireLink.on] as? Bool) ?? false
            if on && fresh { rec.start() }
            if !on && rec.on { rec.stop() }
        default:
            break
        }
    }
}
