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

    func dict() -> [String: Any] {
        [
            "on": on, "take": take, "rows": rows, "sent": sent, "pending": pending, "lastError": lastError,
            "watchOpen": watchOpen, "watchTitle": watchTitle, "screenOffSeen": false,
            "hrName": hrName, "hrState": hrState, "hrBpm": hrBpm, "hrRows": hrRows,
            "headOn": headOn, "headRows": headRows, "wristRows": wristRows, "watchBpm": watchBpm,
            "pausedMs": pausedMs, "pauses": pauses, "wirePaused": wirePaused,
            "knockWaiting": knockWaiting, "armed": armed,
            "elapsedMs": startedMs > 0 ? max(0, WireCSV.nowMs() - startedMs) : 0,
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

    private let motion = CSVStream(source: "phone", suffix: "", header: WireCSV.motionHeader)
    private let hr = CSVStream(source: "watch", suffix: "-hr", header: WireCSV.hrHeader)
    private let head = CSVStream(source: "earbuds", suffix: "-head", header: WireCSV.headHeader)
    private var streams: [CSVStream] { [motion, hr, head] }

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
                if !err.isEmpty { self.st.lastError = err } else if sent > 0, self.st.lastError.hasPrefix("Offline") || self.st.lastError.hasPrefix("Server") { self.st.lastError = "" }
                self.publish()
            }
        }
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.wentBackground() }
        nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.cameBack() }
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

        q.sync {
            server = srv
            token = t
            fixedWatchId = watchId ?? -1
            liveWatchId = -1
            sawWatch = false
            ending = false
            closedAt = 0
            gAvg = 0
            lastMoveMs = WireCSV.nowMs()
            lastDM = nil
            bgAt = 0
            for s in streams { s.reset(); s.idx = 0 }
            var n = WireStatus()
            n.on = true
            n.take = String(WireCSV.nowMs(), radix: 36) + String(UUID().uuidString.prefix(6)).lowercased()
            n.startedMs = WireCSV.nowMs()
            n.pending = ChunkStore.waitingCount
            n.hrName = HeartRateStrap.savedName
            st = n
            publish()
        }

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

        headMM.start(on: opq) { [weak self] ms, row in
            guard let self = self else { return }
            self.head.row(ms, row)
            self.st.headRows += 1
            if !self.st.headOn { self.st.headOn = true; self.publish() }
        } onChange: { [weak self] connected in
            guard let self = self else { return }
            self.q.async { self.st.headOn = connected && self.st.headRows > 0; self.publish() }
        }

        if HeartRateStrap.savedId != nil {
            HeartRateStrap.shared.onReading = { [weak self] bpm, rr, contact in
                guard let self = self else { return }
                let ms = WireCSV.nowMs()
                self.q.async {
                    let c = contact == 2 ? "1" : contact == 1 ? "0" : ""
                    if rr.isEmpty { self.hr.row(ms, "\(bpm),,\(c)") }
                    else { for x in rr { self.hr.row(ms, "\(bpm),\(x),\(c)") } }
                    self.st.hrBpm = bpm
                    self.st.hrRows += 1
                    if self.st.hrState != "on" { self.st.hrState = "on"; self.publish() }
                }
            }
            HeartRateStrap.shared.onState = { [weak self] state, note in
                guard let self = self else { return }
                self.q.async {
                    self.st.hrState = state
                    if let note = note { self.st.lastError = note }
                    self.publish()
                }
            }
            HeartRateStrap.shared.connectSaved()
        }

        let take = snapshot.take
        WatchLink.shared.startWatch(take: take)

        let server0 = srv
        q.async {
            self.startTimers()
            ServerClock.shared.refreshIfDue(server: server0)
            self.ping()
        }
        Uploader.shared.kick()
        return nil
    }

    func stop() { q.async { self.finish("stopped") } }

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
        let f = DispatchSource.makeTimerSource(queue: q)
        f.schedule(deadline: .now() + 30, repeating: 30, leeway: .seconds(1))
        f.setEventHandler { [weak self] in
            guard let self = self, self.st.on else { return }
            self.flushAll()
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
        // A phone on a body never sits dead still (breathing, pulse). On a table it does.
        let mag = (ax * ax + ay * ay + az * az).squareRoot()
        gAvg = gAvg == 0 ? mag : gAvg + (mag - gAvg) * 0.01
        if abs(mag - gAvg) > 0.06 || spin > 0.03 { lastMoveMs = WireCSV.nowMs() }
        if st.rows == 1 { publish() }
    }

    // MARK: chunks (on q)

    private var currentWatchId: Int64 { fixedWatchId > 0 ? fixedWatchId : liveWatchId }

    private func flushAll() {
        for s in streams { write(s) }
        st.pending = ChunkStore.waitingCount
        publish()
    }

    private func write(_ s: CSVStream) {
        guard s.rows > 0 else { return }
        let name = ChunkStore.Name(take: st.take + s.suffix, idx: s.idx, start: s.start, end: s.end, rows: s.rows,
                                   watchId: currentWatchId, source: s.source, seq: ChunkStore.nextSeq(s.source))
        s.idx += 1
        let data = (s.header + s.body).data(using: .utf8) ?? Data()
        if !ChunkStore.write(data, name: name) { st.lastError = "Could not save a chunk on the phone." }
        s.reset()
    }

    /// A chunk file that arrived from the Apple Watch app. Moved into the queue right away (the
    /// system deletes the original when the delegate call returns). Safe to call from any thread.
    func acceptWatchChunk(file: URL, suffix: String, idx: Int, start: Int64, end: Int64, rows: Int) {
        guard suffix == "-whr" || suffix == "-wrist", rows >= 0, start > 0, end >= start else { return }
        guard let fh = try? FileHandle(forReadingFrom: file) else { return }
        let first = (try? fh.read(upToCount: 9)) ?? nil
        try? fh.close()
        guard let lead = first, String(data: lead, encoding: .utf8) == "epoch_ms," else { return }
        let take: String = q.sync { st.take.isEmpty ? String(WireCSV.nowMs(), radix: 36) + "w" : st.take }
        let wid: Int64 = q.sync { currentWatchId }
        let name = ChunkStore.Name(take: take + suffix, idx: idx, start: start, end: end, rows: rows,
                                   watchId: wid, source: "watch", seq: ChunkStore.nextSeq("watch"))
        let to = ChunkStore.dir.appendingPathComponent(name.fileName)
        do { try FileManager.default.moveItem(at: file, to: to) } catch {
            do { try FileManager.default.copyItem(at: file, to: to) } catch { return }
        }
        q.async {
            if suffix == "-wrist" { self.st.wristRows += Int64(rows) }
            self.lastWatchMs = WireCSV.nowMs()
            self.st.pending = ChunkStore.waitingCount
            self.publish()
        }
        if !snapshot.on { Uploader.shared.kick() }   // late chunks after the Watch still go up
    }

    func noteWatchPulse(_ bpm: Int) {
        q.async {
            self.st.watchBpm = bpm
            self.lastWatchMs = WireCSV.nowMs()
            self.publish()
        }
    }

    // MARK: the laptop's Watch (on q)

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
        let body: [String: Any] = [
            "recording": st.on,
            "watch_id": widValue,
            "streams": streams,
            "gadgets": ["watch": watch, "earbuds": st.headOn],
        ]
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

    /// iOS stops motion for apps that are not on screen. Save what we have, upload it, and note the gap.
    private func wentBackground() {
        guard snapshot.on else { return }
        let bg = BackgroundTask()
        bg.begin("wire-flush")
        q.async {
            self.bgAt = WireCSV.nowMs()
            self.flushAll()
            Uploader.shared.kick { DispatchQueue.main.async { bg.end() } }
        }
    }

    private func cameBack() {
        q.async {
            guard self.st.on, self.bgAt > 0 else { return }
            let gap = WireCSV.nowMs() - self.bgAt
            self.bgAt = 0
            self.st.pausedMs += gap
            self.st.pauses += 1
            let s = gap / 1000
            self.st.lastError = "Paused \(s / 60):" + String(format: "%02d", s % 60) + " while the app was off screen. Keep Scenapse open with the screen on."
            self.publish()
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
        for s in streams { write(s) }
        st.on = false
        st.hrState = "off"
        st.headOn = false
        st.knockWaiting = false
        st.pending = ChunkStore.waitingCount
        let take = st.take
        publish()
        Task { @MainActor in
            KnockDetector.shared.disarm()
            WatchLink.shared.stopWatch(take: take)
        }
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
