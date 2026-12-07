import Foundation
import HealthKit

// The iPhone's own workout session (iOS 26 and later), used only when no Apple Watch mirrors one.
//
// FOR WHOEVER BUILDS THIS: iOS 26 opened HKWorkoutSession and HKLiveWorkoutBuilder to the iPhone
// (WWDC 2025, session 322). This file could not be compiled where it was written. It is fenced so
// that Xcode 16 and earlier skip it. If Xcode 26 or later reports an error in this file, replace the
// bodies of startPhoneWorkout() and stopPhoneWorkout() with `return false` and nothing: the rest of
// the app does not depend on what they do, only that they exist.

extension StayAwake {
    /// Main queue. Returns true when an iPhone workout session is now running.
    func startPhoneWorkout() -> Bool {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            guard HKHealthStore.isHealthDataAvailable(), own == nil else { return false }
            let cfg = HKWorkoutConfiguration()
            cfg.activityType = .other
            cfg.locationType = .indoor
            do {
                let s = try HKWorkoutSession(healthStore: store, configuration: cfg)
                let b = s.associatedWorkoutBuilder()
                b.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: cfg)
                s.delegate = self
                let t0 = Date()
                s.startActivity(with: t0)
                b.beginCollection(withStart: t0) { _, _ in }
                own = s
                ownBuilder = b
                HealthLog.shared.add("phone-workout", "started")
                return true
            } catch {
                HealthLog.shared.add("phone-workout", "refused: \(error.localizedDescription)")
                return false
            }
        }
        #endif
        return false
    }

    /// Main queue. Ends the iPhone's session and throws the workout away (nothing reaches Health).
    func stopPhoneWorkout() {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            guard let s = own else { return }
            let b = ownBuilder as? HKLiveWorkoutBuilder
            own = nil
            ownBuilder = nil
            s.end()
            b?.endCollection(withEnd: Date()) { _, _ in b?.discardWorkout() }
        }
        #endif
    }
}
