import Foundation

/// Chunks on disk. Every 30 s each stream is written here first, then uploaded; a chunk leaves the
/// phone only after the server has taken it. File name (same as the Android app):
///   take+suffix _ idx _ startMs _ endMs _ rows _ watchId _ source _ seq .csv
enum ChunkStore {
    static let dir: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var d = base.appendingPathComponent("wire-out", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        var rv = URLResourceValues()
        rv.isExcludedFromBackup = true
        try? d.setResourceValues(rv)
        return d
    }()

    static let rejectedDir: URL = {
        let d = dir.appendingPathComponent("rejected", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    struct Name {
        let take: String
        let idx: Int
        let start: Int64
        let end: Int64
        let rows: Int
        let watchId: Int64
        let source: String
        let seq: Int64

        var fileName: String {
            "\(take)_\(String(format: "%05d", idx))_\(start)_\(end)_\(rows)_\(watchId)_\(source)_\(seq).csv"
        }

        init(take: String, idx: Int, start: Int64, end: Int64, rows: Int, watchId: Int64, source: String, seq: Int64) {
            self.take = take; self.idx = idx; self.start = start; self.end = end
            self.rows = rows; self.watchId = watchId; self.source = source; self.seq = seq
        }

        init?(fileName: String) {
            guard fileName.hasSuffix(".csv") else { return nil }
            let p = fileName.dropLast(4).split(separator: "_", omittingEmptySubsequences: false).map(String.init)
            guard p.count == 8,
                  let idx = Int(p[1]), let start = Int64(p[2]), let end = Int64(p[3]),
                  let rows = Int(p[4]), let wid = Int64(p[5]), let seq = Int64(p[7]) else { return nil }
            self.init(take: p[0], idx: idx, start: start, end: end, rows: rows, watchId: wid, source: p[6], seq: seq)
        }
    }

    private static let seqLock = NSLock()

    /// Next seq for a server stream (phone, watch, earbuds). Starts at 1 and never repeats on this install.
    static func nextSeq(_ stream: String) -> Int64 {
        seqLock.lock()
        defer { seqLock.unlock() }
        let key = "seq-" + stream
        let n = Int64(UserDefaults.standard.integer(forKey: key)) + 1
        UserDefaults.standard.set(Int(n), forKey: key)
        return n
    }

    @discardableResult
    static func write(_ csv: Data, name: Name) -> Bool {
        let url = dir.appendingPathComponent(name.fileName)
        do {
            try csv.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            return true
        } catch {
            return false
        }
    }

    static func files(in d: URL) -> [URL] {
        let all = (try? FileManager.default.contentsOfDirectory(at: d, includingPropertiesForKeys: nil)) ?? []
        return all.filter { $0.pathExtension == "csv" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    static var pending: [URL] { files(in: dir) }
    static var rejected: [URL] { files(in: rejectedDir) }
    static var waitingCount: Int { pending.count + rejected.count }
}
