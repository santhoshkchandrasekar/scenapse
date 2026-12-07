import Foundation
import CoreMotion
import HealthKit
import WatchConnectivity

/// The watch side of a Watch: a workout session (the only way a third-party watch app reads pulse
/// every few seconds and keeps running with the screen off), heart-rate samples as HealthKit saves
/// them, and wrist motion at 50 Hz for the AI core's wrist reactions (jolt, hand to face, clap,
/// tapping along). Every 30 s each stream becomes a CSV file that goes to the iPhone as a
/// WatchConnectivity file transfer. A file is deleted only once the transfer has finished.
/// The workout is discarded at the end, so nothing is added to Activity or Workouts.
final class WorkoutRecorder: NSObject, ObservableObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
    static let shared = WorkoutRecorder()

    // UI state, changed on the main queue only
    @Published private(set) var on = false
    @Published private(set) var bpm = 0
    @Published private(set) var note = ""
    @Published private(set) var startedAt: Date?

    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var hrQuery: HKAnchoredObjectQuery?
    private var starting = false
    private var lastPulseSent = Date.distantPast

    private let mm = CMMotionManager()
    private let q = DispatchQueue(label: "app.scenapse.watch", qos: .userInitiated)
    private lazy var opq: OperationQueue = {
        let o = OperationQueue()
        o.maxConcurrentOperationCount = 1
        o.underlyingQueue = q
        return o
    }()
    private var timer: DispatchSourceTimer?

    // touched on q only
    private let hr = CSVStream(source: "watch", suffix: "-whr", header: WireCSV.hrHeader)
    private let wrist = CSVStream(source: "watch", suffix: "-wrist", header: WireCSV.wristHeader)
    private var idx = 0

    static let outDir: URL = {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("wire-out", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    // MARK: start / stop (main queue)

    /// Asks for Health access without starting anything (shown once, on the first open).
    func authorize() {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        let read: Set<HKObjectType> = [HKQuantityType(.heartRate)]
        store.requestAuthorization(toShare: share, read: read) { _, _ in }
    }

    func start() {
        guard !on, !starting else { return }
        guard HKHealthStore.isHealthDataAvailable() else { note = "Health is not available on this watch."; return }
        starting = true
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        let read: Set<HKObjectType> = [HKQuantityType(.heartRate)]
        store.requestAuthorization(toShare: share, read: read) { _, _ in
            DispatchQueue.main.async { self.begin() }
        }
    }

    private func begin() {
        starting = false
        guard !on else { return }
        let cfg = HKWorkoutConfiguration()
        cfg.activityType = .other
        cfg.locationType = .indoor
        let s: HKWorkoutSession
        do {
            s = try HKWorkoutSession(healthStore: store, configuration: cfg)
        } catch {
            note = "Could not start. Allow Health access for Scenapse in the Watch app on your iPhone."
            return
        }
        let b = s.associatedWorkoutBuilder()
        b.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: cfg)
        s.delegate = self
        b.delegate = self
        session = s
        builder = b
        let t0 = Date()
        s.startActivity(with: t0)
        b.beginCollection(withStart: t0) { _, _ in }
        startHeartRate(from: t0)

        on = true
        note = ""
        bpm = 0
        startedAt = t0
        q.async {
            self.hr.reset()
            self.wrist.reset()
        }
        if mm.isAccelerometerAvailable {
            mm.accelerometerUpdateInterval = 0.02   // 50 Hz, as on Wear OS
            mm.startAccelerometerUpdates(to: opq) { [weak self] d, _ in
                guard let self = self, let d = d else { return }
                let g = WireCSV.g
                // Android sign convention, m/s² (Core Motion reports -1 g on z for a face-up device)
                let a = d.acceleration
                self.wrist.row(WireCSV.epochMs(sinceBoot: d.timestamp),
                               WireCSV.f3(-a.x * g) + "," + WireCSV.f3(-a.y * g) + "," + WireCSV.f3(-a.z * g))
            }
        }
        let tm = DispatchSource.makeTimerSource(queue: q)
        tm.schedule(deadline: .now() + 30, repeating: 30, leeway: .seconds(2))
        tm.setEventHandler { [weak self] in
            guard let self = self else { return }
            self.flush()
            DispatchQueue.main.async {
                self.sendPending()
                if let t = self.startedAt, Date().timeIntervalSince(t) > 4.5 * 3600 { self.stop() }   // safety stop
            }
        }
        tm.resume()
        timer = tm
        PhoneLink.shared.sendState(true)
    }

    func stop() {
        guard on else { return }
        on = false
        startedAt = nil
        mm.stopAccelerometerUpdates()
        if let qy = hrQuery { store.stop(qy) }
        hrQuery = nil
        timer?.cancel()
        timer = nil
        session?.end()
        let b = builder
        b?.endCollection(withEnd: Date()) { _, _ in b?.discardWorkout() }
        session = nil
        builder = nil
        q.async {
            self.flush()
            DispatchQueue.main.async { self.sendPending() }
        }
        PhoneLink.shared.sendState(false)
    }

    // MARK: pulse

    private func startHeartRate(from t0: Date) {
        let type = HKQuantityType(.heartRate)
        let pred = HKQuery.predicateForSamples(withStart: t0.addingTimeInterval(-5), end: nil, options: [])
        let handler: (HKAnchoredObjectQuery, [HKSample]?, [HKDeletedObject]?, HKQueryAnchor?, Error?) -> Void = { [weak self] _, samples, _, _, _ in
            self?.take(samples)
        }
        let qy = HKAnchoredObjectQuery(type: type, predicate: pred, anchor: nil, limit: HKObjectQueryNoLimit, resultsHandler: handler)
        qy.updateHandler = handler
        store.execute(qy)
        hrQuery = qy
    }

    private func take(_ samples: [HKSample]?) {
        guard let list = samples as? [HKQuantitySample], !list.isEmpty else { return }
        let unit = HKUnit.count().unitDivided(by: .minute())
        var rows: [(Int64, Int)] = []
        for s in list.sorted(by: { $0.startDate < $1.startDate }) {
            let b = Int(s.quantity.doubleValue(for: unit).rounded())
            if b > 0 { rows.append((Int64((s.startDate.timeIntervalSince1970 * 1000).rounded()), b)) }
        }
        guard let last = rows.last else { return }
        let found = rows
        // same columns as the phone's strap stream; the watch sends no beat intervals or contact flag
        q.async { for r in found { self.hr.row(r.0, "\(r.1),,") } }
        DispatchQueue.main.async {
            self.bpm = last.1
            if Date().timeIntervalSince(self.lastPulseSent) > 10 {
                self.lastPulseSent = Date()
                PhoneLink.shared.sendPulse(last.1)
            }
        }
    }

    // MARK: files (flush on q, send on main)

    /// idx _ suffix _ start _ end _ rows .csv
    private func flush() {
        for s in [hr, wrist] where s.rows > 0 {
            let name = "\(String(format: "%05d", idx))_\(s.suffix)_\(s.start)_\(s.end)_\(s.rows).csv"
            idx += 1
            let data = (s.header + s.body).data(using: .utf8) ?? Data()
            try? data.write(to: WorkoutRecorder.outDir.appendingPathComponent(name), options: .atomic)
            s.reset()
        }
    }

    /// Hands every saved chunk that is not already on its way to WatchConnectivity. Chunks wait on
    /// the watch while the iPhone is away and go when it is back.
    func sendPending() {
        guard WCSession.isSupported() else { return }
        let ws = WCSession.default
        guard ws.activationState == .activated else { return }
        let busy = Set(ws.outstandingFileTransfers.map { $0.file.fileURL.lastPathComponent })
        let files = ((try? FileManager.default.contentsOfDirectory(at: WorkoutRecorder.outDir, includingPropertiesForKeys: nil)) ?? [])
            .filter { $0.pathExtension == "csv" }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
        for f in files where !busy.contains(f.lastPathComponent) {
            let p = f.deletingPathExtension().lastPathComponent.split(separator: "_").map(String.init)
            guard p.count == 5, let i = Int(p[0]), let st = Int64(p[2]), let en = Int64(p[3]), let rows = Int(p[4]) else {
                try? FileManager.default.removeItem(at: f)
                continue
            }
            let meta: [String: Any] = [WireLink.suffix: p[1], WireLink.idx: i, WireLink.startMs: st,
                                       WireLink.endMs: en, WireLink.rows: rows]
            ws.transferFile(f, metadata: meta)
        }
    }

    // MARK: HKWorkoutSessionDelegate

    func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
                        from fromState: HKWorkoutSessionState, date: Date) {
        if toState == .ended || toState == .stopped {
            DispatchQueue.main.async { if self.session === workoutSession { self.stop() } }
        }
    }

    func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        DispatchQueue.main.async {
            self.note = "The watch stopped recording: " + error.localizedDescription
            if self.session === workoutSession { self.stop() }
        }
    }

    // MARK: HKLiveWorkoutBuilderDelegate (pulse comes from the anchored query above)

    func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {}

    func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
}
