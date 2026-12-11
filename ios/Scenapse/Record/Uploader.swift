import Foundation

/// Sends chunks to POST /api/recordings (upload contract v1: seq per stream, plus the server clock
/// offset). Works through the folder one file at a time on its own queue. Never deletes a chunk the
/// server has not taken: a refused chunk is parked and retried later without its Watch id.
final class Uploader {
    static let shared = Uploader()

    private let q = DispatchQueue(label: "app.scenapse.upload", qos: .utility)
    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 20
        c.timeoutIntervalForResource = 60
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()
    private var rejectedTry: Date = .distantPast

    /// Called on the upload queue after every pass: (sent this pass, waiting, error or "")
    var onPass: ((Int, Int, String) -> Void)?

    struct Creds { let server: String; let token: String }

    /// The server held a chunk back because the viewer has not finished the consent step (403 "consent_needed",
    /// only once enforcement is on). The chunks stay waiting on the phone; the page shows the step, then they go up.
    static var consentHeld = false
    static let consentCode = 4031

    /// Forgets the sign-in only (a sign-out the viewer chose). Chunks that are still waiting stay.
    static func forgetSignIn() {
        Keychain.set(nil, for: "token")
        Keychain.set(nil, for: "server")
        consentHeld = false
    }

    /// Forgets the sign-in and every chunk still waiting (after a 401: password reset or account deleted, so
    /// those chunks can never be sent).
    static func forget() {
        Keychain.set(nil, for: "token")
        Keychain.set(nil, for: "server")
        consentHeld = false
        for f in ChunkStore.pending + ChunkStore.rejected { try? FileManager.default.removeItem(at: f) }
    }

    static var creds: Creds? {
        guard let s = Keychain.get("server"), let t = Keychain.get("token"), !s.isEmpty, !t.isEmpty else { return nil }
        return Creds(server: s, token: t)
    }

    static func save(server: String, token: String) {
        Keychain.set(server, for: "server")
        Keychain.set(token, for: "token")
    }

    /// Run one pass over the folder. Passes run one after another; `done` runs on the upload queue after this one.
    func kick(done: (() -> Void)? = nil) {
        q.async {
            self.pass()
            done?()
        }
    }

    private func pass() {
        guard let c = Uploader.creds else { onPass?(0, ChunkStore.waitingCount, ""); return }
        var sent = 0
        var err = ""
        for f in ChunkStore.pending {
            guard let n = ChunkStore.Name(fileName: f.lastPathComponent) else {
                // not one of ours: move it aside rather than delete it
                try? FileManager.default.moveItem(at: f, to: ChunkStore.rejectedDir.appendingPathComponent(f.lastPathComponent))
                continue
            }
            let code = post(c, file: f, name: n, watchId: n.watchId)
            if code == 200 {
                try? FileManager.default.removeItem(at: f); sent += 1; err = ""; Uploader.consentHeld = false
            } else if code == Uploader.consentCode {
                Uploader.consentHeld = true
                err = "Finish setting up on Scenapse to send this recording. It is kept on the phone."; break
            } else if code == 401 {
                err = "Signed out. Sign in again; your recording is kept on the phone."; break
            } else if code >= 400 && code < 500 && code != 408 && code != 429 {
                err = "Server refused a chunk (\(code)). It is kept on the phone."
                let to = ChunkStore.rejectedDir.appendingPathComponent(f.lastPathComponent)
                if (try? FileManager.default.moveItem(at: f, to: to)) == nil { break }
            } else if code <= 0 {
                err = "Offline. Chunks are kept and sent when the connection is back."; break
            } else {
                err = "Server busy (\(code)). Will retry."; break
            }
        }
        sent += retryRejected(c)
        onPass?(sent, ChunkStore.waitingCount, err)
    }

    /// Parked chunks: at most every 5 minutes, sent again with no Watch id (the server places them by time).
    private func retryRejected(_ c: Creds) -> Int {
        guard Date().timeIntervalSince(rejectedTry) > 300 else { return 0 }
        rejectedTry = Date()
        var sent = 0
        for f in ChunkStore.rejected {
            guard let n = ChunkStore.Name(fileName: f.lastPathComponent) else { continue }
            let code = post(c, file: f, name: n, watchId: -1)
            if code == 200 { try? FileManager.default.removeItem(at: f); sent += 1 }
            else if code == 401 || code == Uploader.consentCode || code <= 0 || code >= 500 || code == 408 || code == 429 { break }
        }
        return sent
    }

    /// Multipart POST, the same fields the Android app sends. Returns the HTTP status, or 0 when offline.
    private func post(_ c: Creds, file: URL, name n: ChunkStore.Name, watchId: Int64) -> Int {
        guard let csv = try? Data(contentsOf: file), let url = URL(string: c.server + "/api/recordings") else { return 0 }
        let b = "----scenapse" + UUID().uuidString.replacingOccurrences(of: "-", with: "")
        var body = Data()
        func field(_ k: String, _ v: String) {
            body.append("--\(b)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".data(using: .utf8)!)
        }
        field("take", n.take)
        field("idx", String(n.idx))
        field("start_ms", String(n.start))
        field("end_ms", String(n.end))
        field("rows", String(n.rows))
        if watchId > 0 { field("watch_id", String(watchId)) }
        if n.source != "phone" { field("source", n.source) }
        if n.seq > 0 {
            field("v", "1")
            field("seq", String(n.seq))
            let clk = ServerClock.shared.current
            if clk.rtt >= 0 {
                field("clock_offset_ms", String(clk.offset))
                field("clock_rtt_ms", String(clk.rtt))
            }
        }
        body.append("--\(b)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"chunk.csv\"\r\nContent-Type: text/csv\r\n\r\n".data(using: .utf8)!)
        body.append(csv)
        body.append("\r\n--\(b)--\r\n".data(using: .utf8)!)

        var r = URLRequest(url: url)
        r.httpMethod = "POST"
        r.setValue("Bearer " + c.token, forHTTPHeaderField: "Authorization")
        r.setValue("multipart/form-data; boundary=" + b, forHTTPHeaderField: "Content-Type")
        let res = Uploader.send(session, r, body: body)
        if res.code == 403, let d = res.data, let t = String(data: d, encoding: .utf8), t.contains("consent_needed") {
            return Uploader.consentCode
        }
        return res.code
    }

    /// Blocking request for use on a background queue. Returns (status, body); status 0 = no answer.
    static func send(_ s: URLSession, _ r: URLRequest, body: Data? = nil) -> (code: Int, data: Data?) {
        let sem = DispatchSemaphore(value: 0)
        let box = ResultBox()
        let done: (Data?, URLResponse?, Error?) -> Void = { d, resp, _ in
            box.code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            box.data = d
            sem.signal()
        }
        let task: URLSessionTask
        if let body = body { task = s.uploadTask(with: r, from: body, completionHandler: done) }
        else { task = s.dataTask(with: r, completionHandler: done) }
        task.resume()
        sem.wait()
        return (box.code, box.data)
    }
}

private final class ResultBox {
    var code = 0
    var data: Data?
}

/// NTP-style offset to the server clock: shortest of 5 round trips to GET /api/time, every 5 minutes.
final class ServerClock {
    static let shared = ServerClock()
    private let q = DispatchQueue(label: "app.scenapse.clock", qos: .utility)
    private let lock = NSLock()
    private var offset: Int64 = 0
    private var rtt: Int64 = -1
    private var measuredAt: Date = .distantPast
    private let session = URLSession(configuration: .ephemeral)

    var current: (offset: Int64, rtt: Int64) {
        lock.lock(); defer { lock.unlock() }
        return (offset, rtt)
    }

    func refreshIfDue(server: String) {
        lock.lock()
        let due = Date().timeIntervalSince(measuredAt) > 300
        if due { measuredAt = Date() }
        lock.unlock()
        guard due, let url = URL(string: server + "/api/time") else { return }
        q.async {
            var best = Int64.max
            var off: Int64 = 0
            for _ in 0..<5 {
                var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 5)
                r.httpMethod = "GET"
                let t0 = WireCSV.nowMs()
                let res = Uploader.send(self.session, r)
                let t1 = WireCSV.nowMs()
                guard res.code == 200, let d = res.data,
                      let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                      let s = (o["server_ms"] as? NSNumber)?.doubleValue else { continue }
                let trip = t1 - t0
                if trip < best { best = trip; off = Int64((s - Double(t0 + t1) / 2).rounded()) }
            }
            if best != Int64.max {
                self.lock.lock(); self.offset = off; self.rtt = best; self.lock.unlock()
            }
        }
    }
}
