import Foundation

/// One CSV stream that reaches the disk as it is recorded, so a closed or killed app loses seconds,
/// not a chunk. (The same design as Journal.java in the Android app, which is unit-tested.)
///
///   row()      adds a reading to a small buffer in memory
///   sync()     every 2 s: appends the buffer to an open ".part" file
///   rotate()   every 30 s: closes the part and renames it to a finished chunk (ChunkStore.Name)
///   recover()  at start: any part left by a killed app becomes a chunk
///
/// A reading is dropped in one case only: the disk refuses writes for so long that the buffer passes
/// maxBuffer (about 20 minutes of motion); the oldest rows go first and are counted in `dropped`.
/// Not thread safe: use it on one queue (the recorder's).
final class Journal {
    static let maxBuffer = 16 << 20

    static let openDir: URL = {
        let d = ChunkStore.dir.appendingPathComponent("open", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    let source: String   // phone | watch | earbuds
    let suffix: String   // "" for phone motion, "-hr", "-head"
    let header: String
    private(set) var idx = 0
    private(set) var rows = 0
    private(set) var dropped: Int64 = 0
    private var take = ""
    private var buf = ""
    private var start: Int64 = -1
    private var end: Int64 = -1
    private var part: URL?
    private var partStarted = false

    init(source: String, suffix: String, header: String) {
        self.source = source
        self.suffix = suffix
        self.header = header
    }

    func open(take: String, idx: Int) {
        self.take = take
        self.idx = idx
        buf = ""
        buf.reserveCapacity(1 << 16)
        start = -1
        end = -1
        rows = 0
        part = nil
        partStarted = false
    }

    func row(_ ms: Int64, _ rest: String) {
        if start < 0 { start = ms }
        end = ms
        buf += String(ms)
        buf += ","
        buf += rest
        buf += "\n"
        rows += 1
        if buf.utf8.count > Journal.maxBuffer { dropOldestHalf() }
    }

    /// The disk has refused writes for a long time: let the oldest half go, whole lines only.
    private func dropOldestHalf() {
        let lines = buf.split(separator: "\n", omittingEmptySubsequences: true)
        let lose = lines.count / 2
        guard lose > 0 else { return }
        buf = lines[lose...].joined(separator: "\n") + "\n"
        rows -= lose
        dropped += Int64(lose)
        if !partStarted, let first = lines[lose...].first, let c = first.firstIndex(of: ","), let ms = Int64(first[first.startIndex..<c]) {
            start = ms
        }
    }

    /// Moves the buffer to the part file. Returns false when the disk refused; the rows stay in memory.
    @discardableResult
    func sync() -> Bool {
        if buf.isEmpty { return true }
        let url: URL
        if let p = part {
            url = p
        } else {
            url = Journal.openDir.appendingPathComponent("\(take)\(suffix)_\(idx)_\(source).part")
            part = url
        }
        let text = partStarted ? buf : header + buf
        guard let data = text.data(using: .utf8) else { return false }
        if !FileManager.default.fileExists(atPath: url.path) {
            // readable and writable while the phone is locked (after the first unlock since it was switched on)
            let ok = FileManager.default.createFile(atPath: url.path, contents: nil,
                                                    attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
            if !ok { return false }
        }
        guard let fh = try? FileHandle(forWritingTo: url) else { return false }
        defer { try? fh.close() }
        var before: UInt64 = 0
        do {
            before = try fh.seekToEnd()
            try fh.write(contentsOf: data)
        } catch {
            // a half-written tail would be recorded twice on the retry: cut it off again
            try? fh.truncate(atOffset: before)
            return false
        }
        partStarted = true
        buf = ""
        buf.reserveCapacity(1 << 16)
        return true
    }

    /// Finishes the open part as a chunk file in the upload folder.
    /// Returns false only when there were rows and the disk refused (they are kept for the next try).
    @discardableResult
    func rotate(watchId: Int64) -> Bool {
        if rows == 0 { return true }
        guard sync(), let p = part else { return false }
        let name = ChunkStore.Name(take: take + suffix, idx: idx, start: start, end: end, rows: rows,
                                   watchId: watchId, source: source, seq: ChunkStore.nextSeq(source))
        let to = ChunkStore.dir.appendingPathComponent(name.fileName)
        do { try FileManager.default.moveItem(at: p, to: to) } catch { return false }
        idx += 1
        start = -1
        end = -1
        rows = 0
        part = nil
        partStarted = false
        return true
    }

    /// Turns every part file left by a killed app into a chunk. A torn last line (the app died
    /// mid-write) is cut off; nothing else is touched. Returns the next free idx for each
    /// take+suffix that had a part, so a resumed Watch never uses a chunk number twice.
    static func recover(sessionTake: String, sessionWatchId: Int64) -> [String: Int] {
        var next: [String: Int] = [:]
        let fm = FileManager.default
        let all = (try? fm.contentsOfDirectory(at: openDir, includingPropertiesForKeys: nil)) ?? []
        for f in all where f.pathExtension == "part" {
            let p = f.deletingPathExtension().lastPathComponent.split(separator: "_", omittingEmptySubsequences: false).map(String.init)
            guard p.count == 3, let idx = Int(p[1]), idx >= 0, !p[0].isEmpty, !p[2].isEmpty else { continue }   // not ours: leave it
            guard let data = try? Data(contentsOf: f), let text = String(data: data, encoding: .utf8) else { continue }
            // keep whole lines only
            var body = text
            if !body.hasSuffix("\n") {
                if let lastNL = body.lastIndex(of: "\n") { body = String(body[...lastNL]) } else { body = "" }
            }
            let lines = body.split(separator: "\n", omittingEmptySubsequences: true)
            var first: Int64 = -1
            var last: Int64 = -1
            var rows = 0
            for line in lines.dropFirst() {   // the first line is the header
                guard let c = line.firstIndex(of: ","), let ms = Int64(line[line.startIndex..<c]), ms > 0 else { continue }
                if first < 0 { first = ms }
                last = ms
                rows += 1
            }
            if rows == 0 { try? fm.removeItem(at: f); continue }   // a header at most: no readings in it
            if body.utf8.count != data.count {
                guard let trimmed = body.data(using: .utf8), (try? trimmed.write(to: f, options: .atomic)) != nil else { continue }
            }
            let wid: Int64 = (!sessionTake.isEmpty && p[0].hasPrefix(sessionTake)) ? sessionWatchId : -1
            let name = ChunkStore.Name(take: p[0], idx: idx, start: first, end: last, rows: rows,
                                       watchId: wid, source: p[2], seq: ChunkStore.nextSeq(p[2]))
            let to = ChunkStore.dir.appendingPathComponent(name.fileName)
            if (try? fm.moveItem(at: f, to: to)) != nil {
                if (next[p[0]] ?? 0) <= idx { next[p[0]] = idx + 1 }
            }
        }
        return next
    }
}

/// The Watch being recorded, saved on disk so that an app that was closed or killed carries on with
/// the same take, the same chunk numbers and the same Watch instead of starting a second recording.
/// (The sign-in token is not in here: it stays in the Keychain.)
struct SavedSession: Codable {
    /// A saved session older than this is not resumed: the film is over.
    static let resumeMaxMs: Int64 = 3 * 60 * 60_000

    var active = false
    var take = ""
    var server = ""
    var fixedWatchId: Int64 = -1
    var liveWatchId: Int64 = -1
    var startedMs: Int64 = 0
    var lastAliveMs: Int64 = 0
    var sawWatch = false
    var armed = false
    var knockSession = false
    var resumes = 0
    var idx: [String: Int] = [:]   // next chunk idx per stream suffix ("" = phone motion)

    var watchId: Int64 { fixedWatchId > 0 ? fixedWatchId : liveWatchId }

    func resumable(_ nowMs: Int64) -> Bool {
        active && !take.isEmpty && !server.isEmpty
            && nowMs - lastAliveMs >= -60_000 && nowMs - lastAliveMs < SavedSession.resumeMaxMs
    }

    private static var url: URL { ChunkStore.dir.appendingPathComponent("session.json") }

    @discardableResult
    func save() -> Bool {
        guard let d = try? JSONEncoder().encode(self) else { return false }
        // atomic: a kill in the middle of a save leaves the old file whole
        return (try? d.write(to: SavedSession.url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
    }

    static func load() -> SavedSession? {
        guard let d = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(SavedSession.self, from: d)
    }

    static func clear() { try? FileManager.default.removeItem(at: url) }
}

/// Counts holes in a sensor stream from the readings' own time stamps. A hole is a step between two
/// readings longer than `gapMs` (250 ms = 25 readings missing at 100 Hz). Use on one queue.
struct GapMeter {
    let gapMs: Int64
    private(set) var gaps = 0
    private(set) var totalMs: Int64 = 0
    private(set) var maxMs: Int64 = 0
    private var first: Int64 = -1
    private var last: Int64 = -1
    private var n: Int64 = 0

    init(gapMs: Int64 = 250) { self.gapMs = gapMs }

    /// Returns the length of the hole that just closed (ms), or 0.
    mutating func feed(_ ms: Int64) -> Int64 {
        var hole: Int64 = 0
        if last >= 0 {
            let d = ms - last
            if d > gapMs {
                gaps += 1
                totalMs += d
                if d > maxMs { maxMs = d }
                hole = d
            }
        } else {
            first = ms
        }
        last = ms
        n += 1
        return hole
    }

    /// Readings per second over the time that was really recorded (holes left out).
    var hz: Double {
        let span = last - first - totalMs
        return n < 2 || span <= 0 ? 0 : Double(n - 1) * 1000.0 / Double(span)
    }
}

/// A small diary of what went wrong (and recovered) during a Watch: gaps, restarts, lost Bluetooth,
/// full storage, time off screen. One CSV line per event: t_ms,event,detail. Kept on the phone and
/// capped at `maxBytes` (the older half is dropped). Safe to call from any thread.
final class HealthLog {
    static let shared = HealthLog()
    static let maxBytes = 256 * 1024
    private static let header = "t_ms,event,detail\n"
    private let q = DispatchQueue(label: "app.scenapse.health", qos: .utility)
    private let url: URL = ChunkStore.dir.appendingPathComponent("wire-health.txt")

    func add(_ event: String, _ detail: String = "") {
        let ms = WireCSV.nowMs()
        q.async {
            let d = detail.replacingOccurrences(of: ",", with: ";").replacingOccurrences(of: "\n", with: " ")
            let line = "\(ms),\(event),\(d)\n"
            let fm = FileManager.default
            var existing = (try? Data(contentsOf: self.url)) ?? Data()
            if existing.count > HealthLog.maxBytes {
                // keep the newer half, from the start of a whole line
                let half = existing.subdata(in: (existing.count / 2)..<existing.count)
                if let nl = half.firstIndex(of: 0x0A) {
                    existing = Data(HealthLog.header.utf8) + half.subdata(in: (nl + 1)..<half.endIndex)
                }
            }
            if existing.isEmpty { existing = Data(HealthLog.header.utf8) }
            existing.append(Data(line.utf8))
            if !fm.fileExists(atPath: self.url.path) {
                fm.createFile(atPath: self.url.path, contents: nil,
                              attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
            }
            try? existing.write(to: self.url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
    }

    /// The last `maxBytes` of the diary, for sharing.
    func tail(_ maxBytes: Int = 48 * 1024) -> String {
        q.sync { () -> String in
            guard let d = try? Data(contentsOf: url) else { return "" }
            let cut = d.count > maxBytes ? d.subdata(in: (d.count - maxBytes)..<d.count) : d
            return String(data: cut, encoding: .utf8) ?? ""
        }
    }
}
