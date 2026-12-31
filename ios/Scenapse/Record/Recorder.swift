import Foundation
import CoreMotion
import UIKit

/// What the web layer shows. Same fields as the Android plugin's status(), plus two for iOS
/// (pausedMs, pauses: time lost because the app left the screen).
struct WireStatus {
    var on = false
    var take = ""
    var startedMs: Int64 = 0
    var rows: Int64 = 0
    var sent = 0
    var pending = 0
    var lastError = ""
    var watchOpen = false
    var watchTitle = ""
    var hrName = ""
    var hrState = "off"      // off | connecting | on | lost
    var hrBpm = 0
    var hrRows: Int64 = 0
    var headOn = false
    var headRows: Int64 = 0
    var wristRows: Int64 = 0
    var watchBpm = 0
    var pausedMs: Int64 = 0
    var pauses = 0
    var wirePaused = false   // the viewer paused WIREing on the laptop; the server drops readings in that span
    var knockWaiting = false // the Watch detected screen is waiting for the double tap (no black screen yet)
    var armed = false        // this phone has tapped in (double tap or Start now)
    var knockSession = false // the page asked for the double tap this recording: the black screen waits for `armed`
    // health of the recording (same names as the Android app)
    var gaps = 0             // holes longer than 250 ms in the motion stream
    var gapMs: Int64 = 0
    var maxGapMs: Int64 = 0
    var hz = 0.0             // readings per second really delivered (holes left out)
    var sensorRestarts = 0   // times the watchdog had to restart Core Motion
    var resumes = 0          // times this Watch was carried on after the app was closed or killed
    var droppedRows: Int64 = 0
    var storageFreeMb: Int64 = -1
    var keepAwake = ""       // "" | "mirror" | "workout": what keeps the app recording when the iPhone locks
    var backfilledRows: Int64 = 0  // readings recovered from the system's own recorder for time spent off screen
    var consentNeeded = false // the server is holding chunks until the viewer finishes the consent step
    var signedOut = false     // the server answered 401 to the ping: every token was revoked (password reset, account deleted)

    func dict() -> [String: Any] {
        [
            "on": on, "take": take, "rows": rows, "sent": sent, "pending": pending, "lastError": lastError,
            "watchOpen": watchOpen, "watchTitle": watchTitle, "screenOffSeen": false,
            "hrName": hrName, "hrState": hrState, "hrBpm": hrBpm, "hrRows": hrRows,
            "headOn": headOn, "headRows": headRows, "wristRows": wristRows, "watchBpm": watchBpm,
            "pausedMs": pausedMs, "pauses": pauses, "wirePaused": wirePaused,
            "knockWaiting": knockWaiting, "armed": armed,
            "elapsedMs": startedMs > 0 ? max(0, WireCSV.nowMs() - startedMs) : 0,
            "gaps": gaps, "gapMs": gapMs, "maxGapMs": maxGapMs, "hz": hz, "sensorRestarts": sensorRestarts,
            "resumes": resumes, "droppedRows": droppedRows, "storageFreeMb": storageFreeMb,
            "keepAwake": keepAwake, "backfilledRows": backfilledRows, "consentNeeded": consentNeeded, "signedOut": signedOut,
        ]
    }
}

/// The pocket recorder. iOS gives motion to an app only while it is on screen, so the recording runs
/// with the app open and the black recording screen up (the screen stays on, dimmed to its lowest).
///
/// Streams (each a CSV chunk every 30 s, uploaded to POST /api/recordings, same as Android):
///   phone   : accelerometer 100 Hz + linear acceleration + rotation rate
///   watch   : Apple Watch pulse and wrist motion (from the watch app), or a Bluetooth heart-rate strap
///   earbuds : AirPods head motion (Core Motion headphone API)
/// It pings the backend every 10 s and ends itself after the laptop closes the Watch.
///
/// Built to lose nothing (Dec 7 2026 hardening; the failure table is in RELIABILITY.md):
///   - every reading is on disk within 2 s (Journal); a closed or killed app loses at most those 2 s.
///   - the Watch itself is saved (SavedSession): when the app opens again within 3 hours the same take
///     carries on with the next chunk number.
///   - a watchdog restarts Core Motion if it goes quiet while the app is on screen.
///   - when the iPhone locks: a workout session keeps the app recording where iOS allows it
///     (StayAwake); otherwise the system's own low-rate recorder fills the hole afterwards (Backfill).
///   - a failed write keeps the rows in memory; nothing is deleted that the server has not taken.
final class Recorder {
    static let shared = Recorder()
    static let changed = Notification.Name("ScenapseRecorderChanged")

    let q = DispatchQueue(label: "app.scenapse.recorder", qos: .userInitiated)
    private lazy var opq: OperationQueue = {
        let o = OperationQueue()
        o.maxConcurrentOperationCount = 1
        o.underlyingQueue = q
        o.name = "app.scenapse.motion"
        return o
    }()

    // ---- state, touched only on q ----
    private var st = WireStatus()
    private var server = ""
    private var token = ""
    private var fixedWatchId: Int64 = -1
    private var liveWatchId: Int64 = -1
    private var sawWatch = false
    private var ending = false
    private var closedAt: Int64 = 0
    private var gAvg = 0.0
    private var lastMoveMs: Int64 = 0
    private var lastDM: CMDeviceMotion?
    private var bgAt: Int64 = 0
    private var lastWatchMs: Int64 = 0
    private var flushTimer: DispatchSourceTimer?
    private var pingTimer: DispatchSourceTimer?
    private var syncTimer: DispatchSourceTimer?
    private var saved = SavedSession()
    private var gapMeter = GapMeter()
    private var lastAccelUp: TimeInterval = 0     // systemUptime of the last motion reading
    private var stallStreak = 0
    private var appActive = true
    private var tick = 0
    private var lowStorageSaid = false

    private let motion = Journal(source: "phone", suffix: "", header: WireCSV.motionHeader)
    private let hr = Journal(source: "watch", suffix: "-hr", header: WireCSV.hrHeader)
    private let head = Journal(source: "earbuds", suffix: "-head", header: WireCSV.headHeader)
    private var streams: [Journal] { [motion, hr, head] }

    private let mm = CMMotionManager()
    private let headMM = HeadMotion()
    private let pingSession: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 8
        return URLSession(configuration: c)
    }()

    // ---- snapshot for the main thread ----
    private let lock = NSLock()
    private var snap = WireStatus()

    var snapshot: WireStatus {
        lock.lock(); defer { lock.unlock() }
        return snap
    }

    private init() {
        Uploader.shared.onPass = { [weak self] sent, waiting, err in
            guard let self = self else { return }
            self.q.async {
                self.st.sent += sent
                self.st.pending = waiting
                self.st.consentNeeded = Uploader.consentHeld
                if !err.isEmpty { self.st.lastError = err } else if sent > 0, self.st.lastError.hasPrefix("Offline") || self.st.lastError.hasPrefix("Server") { self.st.lastError = "" }
                self.publish()
            }
        }
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.wentBackground() }
        nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.cameBack() }
        nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.q.async { self?.appActive = true; self?.lastAccelUp = ProcessInfo.processInfo.systemUptime }
        }
        nc.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.q.async { self?.appActive = false }
        }
        // iOS is short of memory or is closing the app: put every reading on disk now
        nc.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
            self?.q.async { self?.syncAll(); HealthLog.shared.add("memory-warning") }
        }
        nc.addObserver(forName: UIApplication.willTerminateNotification, object: nil, queue: .main) { [weak self] _ in
            self?.q.sync { self?.syncAll(); self?.saveSession() }
        }
        StayAwake.shared.arm()
        // A Watch that was cut short by a kill carries on as soon as the app is open again.
        DispatchQueue.main.async { [weak self] in self?.resumeIfInterrupted() }
    }

    /// Main queue. Carries on a saved Watch (same take, next chunk numbers) if the app was closed mid-Watch.
    private func resumeIfInterrupted() {
        // chunks a killed app left half-written become whole chunks first, whatever happens next
        guard !snapshot.on else { return }
        guard let s = SavedSession.load() else { q.async { _ = Journal.recover(sessionTake: "", sessionWatchId: -1); Uploader.shared.kick() }; return }
        guard s.resumable(WireCSV.nowMs()), let c = Uploader.creds, c.server == s.server else {
            SavedSession.clear()
            q.async { _ = Journal.recover(sessionTake: s.take, sessionWatchId: s.watchId); Uploader.shared.kick() }
            return
        }
        _ = begin(server: s.server, token: c.token, watchId: s.fixedWatchId > 0 ? s.fixedWatchId : nil, resume: s)
    }

    private func publish() {
        lock.lock(); snap = st; lock.unlock()
        DispatchQueue.main.async { NotificationCenter.default.post(name: Recorder.changed, object: nil) }
    }

    // MARK: start / stop

    /// Called from the web layer's WIRE up. Returns an error message, or nil when recording started.
    func start(server s: String, token t: String, watchId: Int64?) -> String? {
        var srv = s.trimmingCharacters(in: .whitespacesAndNewlines)
        while srv.hasSuffix("/") { srv.removeLast() }
        guard !srv.isEmpty, !t.isEmpty else { return "Sign in first (server and token are needed)." }
        guard srv.hasPrefix("https://") || srv.hasPrefix("http://") else { return "Server address must start with https://" }
        guard mm.isAccelerometerAvailable else { return "This iPhone has no accelerometer." }
        if snapshot.on { return nil }
        Uploader.save(server: srv, token: t)
        // WIRE up pressed again within minutes of a kill, for the same Watch: carry the same take on
        var resume: SavedSession?
        if let old = SavedSession.load(), old.resumable(WireCSV.nowMs()), WireCSV.nowMs() - old.lastAliveMs < 10 * 60_000,
           old.server == srv, watchId == nil || old.watchId <= 0 || old.watchId == watchId {
            resume = old
        }
        return begin(server: srv, token: t, watchId: watchId, resume: resume)
    }

    private func begin(server srv: String, token t: String, watchId: Int64?, resume: SavedSession?) -> String? {
        guard mm.isAccelerometerAvailable else { return "This iPhone has no accelerometer." }
        if snapshot.on { return nil }

        q.sync {
            server = srv
            token = t
            ending = false
            closedAt = 0
            gAvg = 0
            lastMoveMs = WireCSV.nowMs()
            lastDM = nil
            bgAt = 0
            gapMeter = GapMeter()
            stallStreak = 0
            lowStorageSaid = false
            lastAccelUp = ProcessInfo.processInfo.systemUptime
            // parts left by a killed app become chunks before anything new is written
            let recovered = Journal.recover(sessionTake: resume?.take ?? "", sessionWatchId: resume?.watchId ?? -1)
            var n = WireStatus()
            if var old = resume {
                fixedWatchId = watchId ?? old.fixedWatchId
                liveWatchId = old.liveWatchId
                sawWatch = old.sawWatch
                old.resumes += 1
                old.fixedWatchId = fixedWatchId
                HealthLog.shared.add("resume", "after \(WireCSV.nowMs() - old.lastAliveMs) ms; take \(old.take)")
                saved = old
                n.armed = old.armed
                n.knockSession = old.knockSession
            } else {
                fixedWatchId = watchId ?? -1
                liveWatchId = -1
                sawWatch = false
                var fresh = SavedSession()
                fresh.take = String(WireCSV.nowMs(), radix: 36) + String(UUID().uuidString.prefix(6)).lowercased()
                fresh.startedMs = WireCSV.nowMs()
                fresh.fixedWatchId = fixedWatchId
                saved = fresh
                HealthLog.shared.add("start", "take \(fresh.take)")
            }
            saved.active = true
            saved.server = srv
            for j in streams {
                j.open(take: saved.take, idx: max(saved.idx[j.suffix] ?? 0, recovered[saved.take + j.suffix] ?? 0))
            }
            n.on = true
            n.take = saved.take
            n.startedMs = saved.startedMs
            n.resumes = saved.resumes
            n.pending = ChunkStore.waitingCount
            n.hrName = HeartRateStrap.savedName
            st = n
            saveSession()
            publish()
        }

        startMotion()

        headMM.start(on: opq) { [weak self] ms, row in
            guard let self = self else { return }
            self.head.row(ms, row)
            self.st.headRows += 1
            if !self.st.headOn { self.st.headOn = true; self.publish() }
        } onChange: { [weak self] connected in
            guard let self = self else { return }
            self.q.async { self.st.headOn = connected && self.st.headRows > 0; self.publish() }
        }

        if HeartRateStrap.savedId != nil, Consent.pulse {   // no pulse consent, no strap
            HeartRateStrap.shared.onReading = { [weak self] bpm, rr, contact in
                guard let self = self else { return }
                let ms = WireCSV.nowMs()
                self.q.async {
                    guard self.st.on else { return }
                    let c = contact == 2 ? "1" : contact == 1 ? "0" : ""
                    if rr.isEmpty { self.hr.row(ms, "\(bpm),,\(c)") }
                    else { for x in rr { self.hr.row(ms, "\(bpm),\(x),\(c)") } }
                    self.st.hrBpm = bpm
                    self.st.hrRows += 1
                    if self.st.hrState != "on" { self.st.hrState = "on"; HealthLog.shared.add("hr-on", "\(bpm) bpm"); self.publish() }
                }
            }
            HeartRateStrap.shared.onState = { [weak self] state, note in
                guard let self = self else { return }
                self.q.async {
                    if state == "lost", self.st.hrState != "lost" { HealthLog.shared.add("hr-lost") }
                    self.st.hrState = state
                    if let note = note { self.st.lastError = note }
                    self.publish()
                }
            }
            HeartRateStrap.shared.connectSaved()
        }

        let take = snapshot.take
        WatchLink.shared.startWatch(take: take)
        StayAwake.shared.start { [weak self] kind in
            self?.q.async {
                guard let self = self, self.st.on else { return }
                if self.st.keepAwake != kind { HealthLog.shared.add("keep-awake", kind.isEmpty ? "none" : kind) }
                self.st.keepAwake = kind
                self.publish()
            }
        }
        Backfill.arm(seconds: 5 * 3600)

        let server0 = srv
        q.async {
            self.startTimers()
            ServerClock.shared.refreshIfDue(server: server0)
            self.ping()
        }
        Uploader.shared.kick()
        return nil
    }

    /// Core Motion at 100 Hz. Also used by the watchdog to start it again.
    private func startMotion() {
        mm.accelerometerUpdateInterval = 0.01    // 100 Hz: the pulse method needs the 7 to 13 Hz band
        mm.deviceMotionUpdateInterval = 0.01
        if mm.isDeviceMotionAvailable {
            mm.startDeviceMotionUpdates(to: opq) { [weak self] m, _ in
                guard let m = m else { return }
                self?.lastDM = m
                KnockDetector.shared.feed(m)
            }
        }
        mm.startAccelerometerUpdates(to: opq) { [weak self] a, _ in
            guard let self = self, let a = a else { return }
            self.onAccel(a)
        }
    }

    /// On q.
    private func saveSession() {
        saved.liveWatchId = liveWatchId
        saved.fixedWatchId = fixedWatchId
        saved.sawWatch = sawWatch
        saved.armed = st.armed
        saved.knockSession = st.knockSession
        saved.lastAliveMs = WireCSV.nowMs()
        for j in streams { saved.idx[j.suffix] = j.idx }
        if !saved.save() { HealthLog.shared.add("session-save-failed") }
    }

    /// On q. Every reading in memory goes to the open part files.
    private func syncAll() {
        guard st.on else { return }
        var ok = true
        var dropped: Int64 = 0
        for j in streams {
            if !j.sync() { ok = false }
            dropped += j.dropped
        }
        st.droppedRows = dropped
        if !ok { storageTrouble() }
    }

    private func storageTrouble() {
        let msg = "The iPhone could not save readings (storage full?). Free some space; they are held in memory for now."
        if st.lastError != msg {
            st.lastError = msg
            HealthLog.shared.add("disk-write-failed")
            publish()
        }
    }

    func stop() { q.async { self.finish("stopped") } }

    /// The hold on the recording screen: end the Watch itself, then this phone's recording (BE-22).
    /// POST /api/watches/{id}/end writes the same end the laptop's Stop does, so the laptop takes its WIREd mark
    /// off by itself; in a Splice the server ends only this viewer's own Watch, unless they are the host.
    /// The recording stops whatever the signal is like. An end that did not get through is tried again for
    /// about two minutes; the server answers a repeat without complaint.
    func endWatch() {
        q.async {
            let wid = self.currentWatchId
            if wid > 0, !self.server.isEmpty { self.postEnd(watchId: wid, server: self.server, token: self.token, tries: 6) }
            self.finish("stopped")
        }
    }

    private func postEnd(watchId: Int64, server: String, token: String, tries: Int) {
        guard tries > 0, let url = URL(string: server + "/api/watches/\(watchId)/end") else { return }
        var r = URLRequest(url: url)
        r.httpMethod = "POST"
        r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        r.timeoutInterval = 15
        pingSession.dataTask(with: r) { [weak self] _, resp, _ in
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            if code == 0 || code >= 500 || code == 429 {      // no signal or a busy server: any other answer is final
                self?.q.asyncAfter(deadline: .now() + 20) { self?.postEnd(watchId: watchId, server: server, token: token, tries: tries - 1) }
            }
        }.resume()
    }

    /// The double tap state, shown by the page and used to decide when the black screen comes up.
    func setKnock(waiting: Bool? = nil, armed: Bool? = nil, session: Bool? = nil) {
        q.async {
            guard self.st.on else { return }
            if let w = waiting { self.st.knockWaiting = w }
            if let a = armed { self.st.armed = a }
            if let x = session { self.st.knockSession = x }
            self.publish()
        }
    }

    /// POST /api/watches/{id}/arm from the app itself, so the tap counts even if the page is slow
    /// with the screen off. The page posts too; the server keeps one.
    func postArm(watchId: Int64, how: String) {
        q.async {
            guard watchId > 0, !self.server.isEmpty, let url = URL(string: self.server + "/api/watches/\(watchId)/arm") else { return }
            var r = URLRequest(url: url)
            r.httpMethod = "POST"
            r.setValue("Bearer " + self.token, forHTTPHeaderField: "Authorization")
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try? JSONSerialization.data(withJSONObject: ["how": how])
            r.timeoutInterval = 15
            self.pingSession.dataTask(with: r) { _, _, _ in }.resume()
        }
    }

    private func startTimers() {
        // every 2 s: readings to disk, and is Core Motion still talking?
        let y = DispatchSource.makeTimerSource(queue: q)
        y.schedule(deadline: .now() + 2, repeating: 2, leeway: .milliseconds(200))
        y.setEventHandler { [weak self] in
            guard let self = self, self.st.on else { return }
            self.syncAll()
            self.tick += 1
            if self.tick % 5 == 0 { self.saveSession() }   // every 10 s: "still alive", and which Watch
            self.watchdog()
        }
        y.resume()
        syncTimer = y

        let f = DispatchSource.makeTimerSource(queue: q)
        f.schedule(deadline: .now() + 30, repeating: 30, leeway: .seconds(1))
        f.setEventHandler { [weak self] in
            guard let self = self, self.st.on else { return }
            self.flushAll()
            self.saveSession()
            self.vitals()
            Uploader.shared.kick()
            // a safety stop: no film runs this long
            if WireCSV.nowMs() - self.st.startedMs > Int64(4.5 * 3600 * 1000) { self.finish("too long") }
        }
        f.resume()
        flushTimer = f

        let p = DispatchSource.makeTimerSource(queue: q)
        p.schedule(deadline: .now() + 10, repeating: 10, leeway: .seconds(1))
        p.setEventHandler { [weak self] in
            guard let self = self, self.st.on else { return }
            ServerClock.shared.refreshIfDue(server: self.server)
            self.ping()
        }
        p.resume()
        pingTimer = p
    }

    /// On q. Core Motion went quiet for 3 s while the app is on screen: start it again.
    private func watchdog() {
        st.gaps = gapMeter.gaps
        st.gapMs = gapMeter.totalMs
        st.maxGapMs = gapMeter.maxMs
        st.hz = (gapMeter.hz * 10).rounded() / 10
        guard appActive, bgAt == 0 else { return }   // off screen without a workout session iOS stops motion: that is not a fault
        let age = ProcessInfo.processInfo.systemUptime - lastAccelUp
        if age > 3 {
            stallStreak += 1
            st.sensorRestarts += 1
            HealthLog.shared.add("sensor-stall", "\(Int(age * 1000)) ms; restart \(st.sensorRestarts)")
            lastAccelUp = ProcessInfo.processInfo.systemUptime   // give the restart its own 3 s
            mm.stopAccelerometerUpdates()
            mm.stopDeviceMotionUpdates()
            startMotion()
            if stallStreak >= 3 { st.lastError = "The motion sensors went quiet. Keep Scenapse open with the screen on." }
            publish()
        } else if stallStreak > 0 {
            HealthLog.shared.add("sensor-back", "after \(stallStreak) restart(s)")
            stallStreak = 0
            if st.lastError.hasPrefix("The motion sensors went quiet") { st.lastError = "" }
            publish()
        }
    }

    /// On q. Free storage, noted for the viewer and the diary.
    private func vitals() {
        if let v = try? ChunkStore.dir.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]),
           let free = v.volumeAvailableCapacityForImportantUsage {
            let mb = free / (1024 * 1024)
            st.storageFreeMb = mb
            if mb < 200, !lowStorageSaid {
                lowStorageSaid = true
                HealthLog.shared.add("storage-low", "\(mb) MB free")
                st.lastError = "iPhone storage is almost full (\(mb) MB left). Free some space so the recording can be saved."
            }
        }
    }

    // MARK: phone motion (on q)

    private func onAccel(_ a: CMAccelerometerData) {
        guard st.on else { return }
        let ms = WireCSV.epochMs(sinceBoot: a.timestamp)
        let g = WireCSV.g
        // Android sign convention (what the web recorder and Android app write): a phone lying face up
        // reads +9.81 on z. Core Motion reads -1 g there, so flip the sign and convert g to m/s².
        let ax = -a.acceleration.x * g, ay = -a.acceleration.y * g, az = -a.acceleration.z * g
        var r = WireCSV.f3(ax) + "," + WireCSV.f3(ay) + "," + WireCSV.f3(az) + ","
        var spin = 0.0
        if let m = lastDM {
            let u = m.userAcceleration
            r += WireCSV.f3(-u.x * g) + "," + WireCSV.f3(-u.y * g) + "," + WireCSV.f3(-u.z * g) + ","
            let w = m.rotationRate   // rad/s, right-handed like Android's gyroscope
            // rot_alpha, rot_beta, rot_gamma = degrees per second about z, x and y (web devicemotion order)
            r += WireCSV.f3(w.z * 180 / .pi) + "," + WireCSV.f3(w.x * 180 / .pi) + "," + WireCSV.f3(w.y * 180 / .pi)
            spin = (w.x * w.x + w.y * w.y + w.z * w.z).squareRoot()
        } else {
            r += ",,,,,"
        }
        motion.row(ms, r)
        st.rows += 1
        lastAccelUp = ProcessInfo.processInfo.systemUptime
        let hole = gapMeter.feed(ms)
        if hole > 1000 { HealthLog.shared.add("gap", "\(hole) ms without motion readings") }
        // A phone on a body never sits dead still (breathing, pulse). On a table it does.
        let mag = (ax * ax + ay * ay + az * az).squareRoot()
        gAvg = gAvg == 0 ? mag : gAvg + (mag - gAvg) * 0.01
        if abs(mag - gAvg) > 0.06 || spin > 0.03 { lastMoveMs = WireCSV.nowMs() }
        if st.rows == 1 { publish() }
    }

    // MARK: chunks (on q)

    private var currentWatchId: Int64 { fixedWatchId > 0 ? fixedWatchId : liveWatchId }

    private func flushAll() {
        var trouble = false
        for j in streams {
            if !j.rotate(watchId: currentWatchId) { trouble = true }
        }
        if trouble { storageTrouble() }
        else if st.lastError.hasPrefix("The iPhone could not save") { st.lastError = "" }
        st.pending = ChunkStore.waitingCount
        publish()
    }

    /// A chunk file that arrived from the Apple Watch app. Moved into the queue right away (the
    /// system deletes the original when the delegate call returns). Safe to call from any thread.
    func acceptWatchChunk(file: URL, suffix: String, idx: Int, start: Int64, end: Int64, rows: Int) {
        guard suffix == "-whr" || suffix == "-wrist", rows >= 0, start > 0, end >= start else { Recorder.park(file); return }
        guard let fh = try? FileHandle(forReadingFrom: file) else { return }
        let first = (try? fh.read(upToCount: 9)) ?? nil
        try? fh.close()
        guard let lead = first, String(data: lead, encoding: .utf8) == "epoch_ms," else { Recorder.park(file); return }
        // Not recording right now (the app was closed, or the Watch already ended): file the chunk under the
        // saved Watch if there is one, else under a take of its own. The watch numbers its chunks with one
        // counter that never restarts, so take + idx is unique whatever happens.
        let live: (String, Int64) = q.sync { (st.take, currentWatchId) }
        var take = live.0
        var wid = live.1
        if take.isEmpty {
            if let s = SavedSession.load(), s.active { take = s.take; wid = s.watchId }
            else { take = "w" + String(start, radix: 36); wid = -1 }
        }
        let name = ChunkStore.Name(take: take + suffix, idx: idx, start: start, end: end, rows: rows,
                                   watchId: wid, source: "watch", seq: ChunkStore.nextSeq("watch"))
        let to = ChunkStore.dir.appendingPathComponent(name.fileName)
        do { try FileManager.default.moveItem(at: file, to: to) } catch {
            do { try FileManager.default.copyItem(at: file, to: to) } catch { Recorder.park(file); return }
        }
        q.async {
            if suffix == "-wrist" { self.st.wristRows += Int64(rows) }
            self.lastWatchMs = WireCSV.nowMs()
            self.st.pending = ChunkStore.waitingCount
            self.publish()
        }
        if !snapshot.on { Uploader.shared.kick() }   // late chunks after the Watch still go up
    }

    /// A file from the watch that could not be read as a chunk. The system deletes the original when the
    /// delegate call returns and the watch has already let go of it, so it is set aside, never dropped.
    static func park(_ file: URL) {
        let to = ChunkStore.rejectedDir.appendingPathComponent("watch-" + UUID().uuidString + ".keep")
        if (try? FileManager.default.moveItem(at: file, to: to)) == nil { try? FileManager.default.copyItem(at: file, to: to) }
        HealthLog.shared.add("watch-file-parked", to.lastPathComponent)
    }

    /// The Apple Watch app's version, from its pulses (watch apps built from Dec 22 2026 send it). Empty until heard.
    private var watchVersion = ""

    func noteWatchPulse(_ bpm: Int, version: String? = nil) {
        q.async {
            if let v = version, !v.isEmpty, v.count <= 40,
               v.unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) || " .()+-_".unicodeScalars.contains($0) }) {
                self.watchVersion = v
            }
            self.st.watchBpm = bpm
            self.lastWatchMs = WireCSV.nowMs()
            self.publish()
        }
    }

    // MARK: the laptop's Watch (on q)

    /// "app 1.0 (2026121306)": sent with each ping so the server keeps which build recorded each Watch (docs/VERSIONS.md).
    private let appVersion: String = {
        let info = Bundle.main.infoDictionary ?? [:]
        return "app \(info["CFBundleShortVersionString"] as? String ?? "?") (\(info["CFBundleVersion"] as? String ?? "?"))"
    }()

    private func pingBody() -> Data {
        let wearLive = WireCSV.nowMs() - lastWatchMs < 30_000
        let watch = wearLive || st.hrState == "on"
        var streams: [String] = []
        if st.on {
            streams.append("phone")
            if watch { streams.append("watch") }
            if st.headOn { streams.append("earbuds") }
        }
        let wid = currentWatchId
        let widValue: Any
        if wid > 0 { widValue = NSNumber(value: wid) } else { widValue = NSNull() }
        var body: [String: Any] = [
            "recording": st.on,
            "watch_id": widValue,
            "streams": streams,
            "gadgets": ["watch": watch, "earbuds": st.headOn],
            "version": appVersion,
        ]
        if wearLive, !watchVersion.isEmpty { body["watch_version"] = "watch " + watchVersion }
        return (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{}".utf8)
    }

    private func ping() {
        guard let url = URL(string: server + "/api/devices/ping") else { return }
        var r = URLRequest(url: url)
        r.httpMethod = "POST"
        r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = pingBody()
        pingSession.dataTask(with: r) { [weak self] data, resp, _ in
            guard let self = self else { return }
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            if code == 401 {
                // the token was revoked: stop now; the page hears signedOut, forgets the sign-in and drops the chunks
                self.q.async {
                    guard self.st.on else { return }
                    self.st.signedOut = true
                    HealthLog.shared.add("signed-out", "401 on ping")
                    self.finish("signed out")
                }
                return
            }
            guard code == 200, let data = data,
                  let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
            let w = o["current_watch"] as? [String: Any]
            let open = w != nil && ((w?["open"] as? Bool) ?? true)
            let title = (w?["title"] as? String) ?? ""
            let id = (w?["id"] as? NSNumber)?.int64Value ?? -1
            let paused = (w?["wire_paused"] as? Bool) ?? false
            self.q.async { self.st.wirePaused = open && paused; self.afterPing(open: open, title: title, id: id) }
        }.resume()
    }

    // After the laptop closes the Watch, keep recording: the viewer may resume after the credits.
    // Stop once the phone has been set down (no body micro-motion) for 2 min after at least 5 min,
    // or after 20 min. Same rule as the Android app.
    private func afterPing(open: Bool, title: String, id: Int64) {
        guard st.on else { return }
        st.watchOpen = open
        st.watchTitle = open ? title : ""
        let now = WireCSV.nowMs()
        if open {
            if id > 0 { liveWatchId = id }
            sawWatch = true; ending = false; closedAt = 0
        } else if sawWatch {
            if !ending { ending = true; closedAt = now }
            let closedFor = now - closedAt
            let setDown = now - lastMoveMs > 2 * 60_000
            if (closedFor > 5 * 60_000 && setDown) || closedFor > 20 * 60_000 { finish("film ended"); return }
        }
        publish()
    }

    // MARK: leaving the screen

    /// iOS stops motion for apps that are not on screen, unless a workout session keeps the app awake
    /// (StayAwake). Save what we have, upload it, and note when the screen was left.
    private func wentBackground() {
        guard snapshot.on else { return }
        let bg = BackgroundTask()
        bg.begin("wire-flush")
        q.async {
            self.bgAt = WireCSV.nowMs()
            self.bgRows = self.st.rows
            self.syncAll()
            self.flushAll()
            self.saveSession()
            HealthLog.shared.add("off-screen", self.st.keepAwake.isEmpty ? "no keep-awake" : self.st.keepAwake)
            Uploader.shared.kick { DispatchQueue.main.async { bg.end() } }
        }
    }

    private var bgRows: Int64 = 0

    private func cameBack() {
        q.async {
            guard self.st.on, self.bgAt > 0 else { return }
            let from = self.bgAt
            let now = WireCSV.nowMs()
            let gap = now - from
            self.bgAt = 0
            self.lastAccelUp = ProcessInfo.processInfo.systemUptime
            // Did readings keep coming while off screen? (They do when a workout session holds the app awake.)
            let got = self.st.rows - self.bgRows
            let expected = gap / 10
            if expected > 0, got * 10 >= expected * 8 {
                HealthLog.shared.add("on-screen", "\(gap) ms off screen; kept recording (\(got) rows)")
                return
            }
            self.st.pausedMs += gap
            self.st.pauses += 1
            let s = gap / 1000
            self.st.lastError = "Paused \(s / 60):" + String(format: "%02d", s % 60) + " while the app was off screen. Keep Scenapse open with the screen on."
            HealthLog.shared.add("on-screen", "\(gap) ms off screen; \(got) rows; asking the system recorder for the rest")
            self.publish()
            Backfill.note(take: self.st.take, fromMs: from, toMs: now)
            self.q.asyncAfter(deadline: .now() + 20) { self.runBackfill() }
        }
    }

    /// On q. Readings the system recorded by itself while the app was off screen (50 Hz, accelerometer
    /// only) become chunks of their own, so the hole in the Watch is filled.
    private func runBackfill() {
        let wid = currentWatchId
        Backfill.run(watchId: wid) { [weak self] rows in
            guard rows > 0 else { return }
            self?.q.async {
                self?.st.backfilledRows += Int64(rows)
                self?.st.pending = ChunkStore.waitingCount
                self?.publish()
                Uploader.shared.kick()
            }
        }
    }

    // MARK: end (on q)

    private func finish(_ why: String) {
        guard st.on else { return }
        mm.stopAccelerometerUpdates()
        mm.stopDeviceMotionUpdates()
        headMM.stop()
        HeartRateStrap.shared.disconnect()
        flushTimer?.cancel(); flushTimer = nil
        pingTimer?.cancel(); pingTimer = nil
        syncTimer?.cancel(); syncTimer = nil
        for j in streams { j.rotate(watchId: currentWatchId) }
        HealthLog.shared.add("end", "\(why); \(st.rows) rows; \(gapMeter.gaps) gaps, \(gapMeter.totalMs) ms; \(st.sensorRestarts) sensor restarts; \(st.resumes) resumes; \(st.pauses) times off screen, \(st.pausedMs) ms; clock re-anchored \(WireCSV.reanchorCount)x")
        st.on = false
        st.hrState = "off"
        st.headOn = false
        st.knockWaiting = false
        st.keepAwake = ""
        st.pending = ChunkStore.waitingCount
        saved.active = false
        SavedSession.clear()   // ended on purpose: nothing to resume
        let take = st.take
        publish()
        Task { @MainActor in
            KnockDetector.shared.disarm()
            WatchLink.shared.stopWatch(take: take)
        }
        StayAwake.shared.stop()
        // the system recorder lags a few minutes: ask it once now and once more later for any time spent off screen
        runBackfill()
        q.asyncAfter(deadline: .now() + 240) { self.runBackfill() }
        // give the watch a few seconds to send its last chunks, then upload everything
        q.asyncAfter(deadline: .now() + 6) { Uploader.shared.kick() }
    }
}

/// A UIKit background task with a reference identity, so closures can end it without capturing a var.
final class BackgroundTask {
    private var id: UIBackgroundTaskIdentifier = .invalid

    func begin(_ name: String) {
        id = UIApplication.shared.beginBackgroundTask(withName: name) { self.end() }
    }

    func end() {
        guard id != .invalid else { return }
        UIApplication.shared.endBackgroundTask(id)
        id = .invalid
    }
}
