import Foundation
import HealthKit

/// Keeps the iPhone app recording when the phone locks.
///
/// iOS gives Core Motion to an app only while the app is awake. An app on screen is awake; an app
/// behind a locked screen is not, unless a workout session is running (Apple's own engineers name
/// HKWorkoutSession as one of the ways a motion app stays awake in the background). Two routes:
///
///   "mirror"   The Apple Watch app runs the workout session (it needs one anyway to read pulse) and
///              mirrors it to this iPhone (iOS 17, watchOS 10). iOS launches or wakes this app and
///              hands it the mirrored session.
///   "workout"  No Apple Watch: on iOS 26 and later an iPhone can run its own workout session
///              (StayAwakePhoneWorkout.swift). The workout is discarded at the end; nothing is added
///              to the Health app.
///
/// On iOS 17 to 25 without a watch there is no route: the recording still needs the app on screen,
/// and Backfill covers time spent off screen at a lower rate.
///
/// NOT YET PROVEN ON A DEVICE (it cannot be tested without a Mac and an iPhone): that Core Motion
/// keeps delivering at 100 Hz behind the lock screen under each route. The recorder measures it
/// (rows received while off screen) and writes the answer to the recording diary as "on-screen".
final class StayAwake: NSObject, HKWorkoutSessionDelegate {
    static let shared = StayAwake()

    let store = HKHealthStore()
    private let lock = NSLock()
    private var mirrored: HKWorkoutSession?
    var own: HKWorkoutSession?            // set by StayAwakePhoneWorkout.swift
    var ownBuilder: AnyObject?            // HKLiveWorkoutBuilder on iOS 26
    private var wanted = false
    private var report: ((String) -> Void)?

    /// Call once at launch, before anything else can start a Watch: iOS may launch the app in the
    /// background just to hand over a mirrored session, and the handler has to be in place by then.
    func arm() {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        store.workoutSessionMirroringStartHandler = { [weak self] session in
            guard let self = self else { return }
            self.lock.lock()
            self.mirrored = session
            let tell = self.report
            self.lock.unlock()
            session.delegate = self
            tell?("mirror")
        }
    }

    /// A Watch began. `report` is called (on any queue) whenever the route changes: "mirror", "workout" or "".
    func start(report: @escaping (String) -> Void) {
        lock.lock()
        wanted = true
        self.report = report
        let already = mirrored != nil
        lock.unlock()
        if already { report("mirror"); return }
        // Give the watch 20 s to start and mirror its session. If nothing arrives (no watch, not worn,
        // out of reach), start the iPhone's own session where iOS allows one.
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in
            guard let self = self else { return }
            self.lock.lock()
            let need = self.wanted && self.mirrored == nil && self.own == nil
            self.lock.unlock()
            if need, self.startPhoneWorkout() { report("workout") }
        }
    }

    /// The Watch ended.
    func stop() {
        lock.lock()
        wanted = false
        report = nil
        mirrored = nil      // the watch ends its own session; the mirror ends with it
        lock.unlock()
        DispatchQueue.main.async { self.stopPhoneWorkout() }
    }

    // MARK: HKWorkoutSessionDelegate

    func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
                        from fromState: HKWorkoutSessionState, date: Date) {
        guard toState == .ended || toState == .stopped else { return }
        lost(workoutSession, why: "ended")
    }

    func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        lost(workoutSession, why: error.localizedDescription)
    }

    func workoutSession(_ workoutSession: HKWorkoutSession, didDisconnectFromRemoteDeviceWithError error: Error?) {
        lost(workoutSession, why: "watch disconnected")
    }

    private func lost(_ session: HKWorkoutSession, why: String) {
        lock.lock()
        let wasMirror = mirrored === session
        let wasOwn = own === session
        if wasMirror { mirrored = nil }
        if wasOwn { own = nil; ownBuilder = nil }
        let tell = report
        let still = wanted
        lock.unlock()
        guard wasMirror || wasOwn, still else { return }
        HealthLog.shared.add("keep-awake-lost", why)
        tell?("")
        // the Watch is still on: try the iPhone's own session so a lock does not stop the recording
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
            guard let self = self else { return }
            self.lock.lock()
            let need = self.wanted && self.mirrored == nil && self.own == nil
            self.lock.unlock()
            if need, self.startPhoneWorkout() { tell?("workout") }
        }
    }
}
