import Foundation
import CoreMotion

/// AirPods head motion (AirPods Pro, AirPods Max, AirPods 3rd generation and later, some Beats).
/// Rows match the Android earbud stream: rotation vector (axis times angle, radians), angular
/// velocity (rad/s), and a counter that goes up each time the earbuds reconnect.
final class HeadMotion: NSObject, CMHeadphoneMotionManagerDelegate {
    private let mm = CMHeadphoneMotionManager()
    private var discontinuity = 0
    private var onChange: ((Bool) -> Void)?
    private var running = false

    static var available: Bool { CMHeadphoneMotionManager().isDeviceMotionAvailable }

    /// `row` runs on `queue` with (epoch ms, csv rest). `onChange` reports connect and disconnect.
    func start(on queue: OperationQueue, row: @escaping (Int64, String) -> Void, onChange: @escaping (Bool) -> Void) {
        guard mm.isDeviceMotionAvailable, !running else { return }
        running = true
        self.onChange = onChange
        mm.delegate = self
        mm.startDeviceMotionUpdates(to: queue) { [weak self] m, _ in
            guard let self = self, let m = m else { return }
            let q = m.attitude.quaternion
            let w = max(-1.0, min(1.0, q.w))
            let angle = 2 * acos(w)
            let s = (1 - w * w).squareRoot()
            var rx = 0.0, ry = 0.0, rz = 0.0
            if s > 1e-6 { rx = q.x / s * angle; ry = q.y / s * angle; rz = q.z / s * angle }
            let v = m.rotationRate
            let parts: [Double] = [rx, ry, rz, v.x, v.y, v.z]
            let rest = parts.map { WireCSV.f3($0) }.joined(separator: ",") + "," + String(self.discontinuity)
            row(WireCSV.epochMs(sinceBoot: m.timestamp), rest)
        }
    }

    func stop() {
        guard running else { return }
        running = false
        mm.stopDeviceMotionUpdates()
        mm.delegate = nil
    }

    func headphoneMotionManagerDidConnect(_ manager: CMHeadphoneMotionManager) {
        onChange?(true)
    }

    func headphoneMotionManagerDidDisconnect(_ manager: CMHeadphoneMotionManager) {
        discontinuity += 1
        onChange?(false)
    }
}
