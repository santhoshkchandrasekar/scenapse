import CryptoKit
import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serves the bundled site (the www folder) at scenapse://app/... so pages get a stable origin:
/// localStorage (theme, saved critiques, sign-in) survives restarts, and fetch to the https
/// backend works through its CORS rules. The files come from inside the app, or from a newer copy
/// that LiveUpdate (below) pulled from the Scenapse host.
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "scenapse"
    static let host = "app"
    static let start = URL(string: "scenapse://app/index.html")!

    private var root: URL { LiveUpdate.shared.root }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL)); return
        }
        let root = self.root   // read once: a live update may switch folders between two requests, never inside one
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        // only files inside www
        guard file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file, options: .alwaysMapped) else {   // mapped: the films section's frame sheets are large
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1",
                                    headerFields: ["Content-Type": "text/plain; charset=utf-8"])!
            urlSchemeTask.didReceive(r)
            urlSchemeTask.didReceive(Data("Not found".utf8))
            urlSchemeTask.didFinish()
            return
        }
        var headers = ["Content-Type": AppSchemeHandler.mime(file.pathExtension),
                       "Accept-Ranges": "bytes",
                       "Cache-Control": "no-cache"]
        // Media (the landing's mp4 sound) asks for byte ranges; answer them, or the sound never starts.
        if let range = urlSchemeTask.request.value(forHTTPHeaderField: "Range"),
           let rg = AppSchemeHandler.byteRange(range, size: data.count) {
            let lo = rg.0, hi = rg.1
            headers["Content-Range"] = "bytes \(lo)-\(hi)/\(data.count)"
            headers["Content-Length"] = String(hi - lo + 1)
            let r = HTTPURLResponse(url: url, statusCode: 206, httpVersion: "HTTP/1.1", headerFields: headers)!
            urlSchemeTask.didReceive(r)
            urlSchemeTask.didReceive(data.subdata(in: lo..<(hi + 1)))
            urlSchemeTask.didFinish()
            return
        }
        headers["Content-Length"] = String(data.count)
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        urlSchemeTask.didReceive(r)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    /// "bytes=a-b", "bytes=a-" or "bytes=-n" (one range only) -> inclusive bounds inside the file, or nil.
    static func byteRange(_ header: String, size: Int) -> (Int, Int)? {
        guard size > 0, header.hasPrefix("bytes="), !header.contains(",") else { return nil }
        let parts = header.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false).map { String($0).trimmingCharacters(in: .whitespaces) }
        guard parts.count == 2 else { return nil }
        var lo: Int, hi: Int
        if parts[0].isEmpty {
            guard let n = Int(parts[1]), n > 0 else { return nil }
            lo = max(0, size - n); hi = size - 1
        } else {
            guard let a = Int(parts[0]) else { return nil }
            lo = a; hi = parts[1].isEmpty ? size - 1 : (Int(parts[1]) ?? size - 1)
        }
        hi = min(hi, size - 1)
        guard lo >= 0, lo <= hi else { return nil }
        return (lo, hi)
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // every response above is sent in one go, so there is nothing left to cancel
    }

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "json", "webmanifest": return "application/json"
        case "svg": return "image/svg+xml"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "webp": return "image/webp"
        case "gif": return "image/gif"
        case "mp4", "m4a": return "video/mp4"
        case "jpg", "jpeg": return "image/jpeg"
        case "png": return "image/png"
        default:
            return UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}


/// Live web updates: the app's screens (the www folder) can be replaced from the Scenapse host without
/// installing a new app. Same rules and file format as android LiveUpdate.java (docs/UPDATES.md in the repo):
///   <base>/manifest.txt   line 1 "scenapse-bundle 1 <version> <min_native>", then "<sha256> <size> <path>"
///   <base>/files/<path>
/// A bundle is taken only if it is newer than the built-in screens and the live copy, and this app's native
/// level is at least min_native. Every file is checked against its sha256, all or nothing. A staged bundle
/// switches in at the next launch, or when the viewer comes back after 2+ minutes away (never while
/// recording). If it fails to load twice it is dropped for good and the built-in screens come back.
/// The built-in screens' version is www/bundle-version.txt, a bare integer in unix seconds (tools/copy-web.js, or the
/// repo's tools/build-app-bundle.js), the same number as the manifest; www/bundle-name.txt is the human line.
final class LiveUpdate {
    /// Raise by one whenever the native side gains something the web screens start to rely on.
    static let nativeLevel = 1
    static let shared = LiveUpdate()

    private let base: URL
    private let url: String
    private let bundled: Int
    private let builtIn: URL
    private let lock = NSLock()
    private let fm = FileManager.default
    private var inUse: URL
    private var inUseVersion = 0
    private var lastCheck = Date.distantPast
    /// min_native from the last manifest read, for "Update available" (WireRecorder.appInfo).
    private(set) var hostNeeds = 0

    private init() {
        base = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("live-web", isDirectory: true)
        builtIn = Bundle.main.resourceURL!.appendingPathComponent("www", isDirectory: true).standardizedFileURL
        // ScenapseHost in Info.plist comes from SCENAPSE_HOST in Config/Scenapse.xcconfig (no https://; empty = off)
        let host = ((Bundle.main.object(forInfoDictionaryKey: "ScenapseHost") as? String) ?? "").trimmingCharacters(in: .whitespaces)
        url = host.isEmpty || host.contains("$(") ? "" : "https://" + host + "/app-bundle/ios"
        let v = builtIn.appendingPathComponent("bundle-version.txt")
        bundled = Int(((try? String(contentsOf: v, encoding: .utf8)) ?? "0").trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0
        hostNeeds = UserDefaults.standard.integer(forKey: "scenapse-bundle-needs")
        inUse = builtIn
        if let d = activeDir() { inUse = d.standardizedFileURL; inUseVersion = Int(d.lastPathComponent) ?? 0 }
    }

    /// The folder the scheme handler serves now.
    var root: URL { lock.lock(); defer { lock.unlock() }; return inUse }

    // state.txt: "<version> <launches without a good load> <good 0|1> <bad version>"
    private func state() -> [Int] {
        var s = [0, 0, 0, 0]
        if let t = try? String(contentsOf: base.appendingPathComponent("state.txt"), encoding: .utf8) {
            let p = t.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: " ")
            for i in 0..<min(4, p.count) { s[i] = Int(p[i]) ?? 0 }
        }
        return s
    }

    private func save(_ s: [Int]) {
        try? fm.createDirectory(at: base, withIntermediateDirectories: true)
        try? s.map(String.init).joined(separator: " ").write(to: base.appendingPathComponent("state.txt"), atomically: true, encoding: .utf8)
    }

    /// The staged folder to serve, or nil for the built-in screens. Counts as one start of that bundle.
    private func activeDir() -> URL? {
        lock.lock(); defer { lock.unlock() }
        var s = state()
        if s[0] == 0 { return nil }
        let d = base.appendingPathComponent(String(s[0]), isDirectory: true)
        let stale = s[0] <= bundled || !fm.fileExists(atPath: d.appendingPathComponent("index.html").path)
        let failed = s[2] == 0 && s[1] >= 2
        if stale || failed {
            if failed { s[3] = s[0] }
            s[0] = 0; s[1] = 0; s[2] = 0; save(s)
            try? fm.removeItem(at: d)
            return nil
        }
        if s[2] == 0 { s[1] += 1; save(s) }
        return d
    }

    /// A staged bundle newer than the one in use switches in. True when the web view should reload.
    func adoptStaged() -> Bool {
        lock.lock(); let staged = state()[0]; lock.unlock()
        guard staged != 0, staged != inUseVersion else { return false }
        guard let d = activeDir() else { return false }
        lock.lock(); inUse = d.standardizedFileURL; inUseVersion = staged; lock.unlock()
        return true
    }

    /// Call when one of our pages finished loading.
    func markGood() {
        lock.lock(); defer { lock.unlock() }
        var s = state()
        if s[0] != 0 && s[0] == inUseVersion && s[2] == 0 { s[2] = 1; s[1] = 0; save(s) }
    }

    /// At most every 6 hours, off the main thread. Done is called on the main thread with true when a newer bundle is staged.
    func checkSoon(force: Bool = false, done: ((Bool) -> Void)? = nil) {
        if !force && Date().timeIntervalSince(lastCheck) < 6 * 3600 { return }
        lastCheck = Date()
        DispatchQueue.global(qos: .utility).async {
            let staged = self.check()
            DispatchQueue.main.async { done?(staged) }
        }
    }

    /// Run off the main thread. True when a newer bundle is staged.
    func check() -> Bool {
        if url.isEmpty { return false }
        guard let mu = URL(string: url + "/manifest.txt"), let md = try? Data(contentsOf: mu), md.count < 1_048_576,
              let text = String(data: md, encoding: .utf8) else { return false }
        let lines = text.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        guard let first = lines.first else { return false }
        let h = first.split(separator: " ")
        guard h.count >= 4, h[0] == "scenapse-bundle", h[1] == "1", let v = Int(h[2]), let need = Int(h[3]) else { return false }
        hostNeeds = need
        UserDefaults.standard.set(need, forKey: "scenapse-bundle-needs")
        lock.lock(); let s = state(); let using = inUseVersion; lock.unlock()
        if v <= bundled || v <= s[0] || v == s[3] || need > LiveUpdate.nativeLevel { return false }
        let cur: URL? = using == 0 ? nil : base.appendingPathComponent(String(using), isDirectory: true)
        let tmp = base.appendingPathComponent("\(v).tmp", isDirectory: true)
        try? fm.removeItem(at: tmp)
        var hasIndex = false
        for ln in lines.dropFirst() {
            let p = ln.split(separator: " ", maxSplits: 2).map(String.init)
            guard p.count == 3, let size = Int(p[1]), LiveUpdate.safe(p[2]) else { try? fm.removeItem(at: tmp); return false }
            let out = tmp.appendingPathComponent(p[2])
            try? fm.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
            var data: Data? = nil
            // a file that has not changed is copied from the screens in use (staged copy or built-in), not downloaded
            for c in [cur, builtIn].compactMap({ $0 }) where data == nil {
                if let old = try? Data(contentsOf: c.appendingPathComponent(p[2]), options: .alwaysMapped), old.count == size, LiveUpdate.sha(old) == p[0] { data = old }
            }
            if data == nil {
                let enc = p[2].split(separator: "/").map { $0.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? String($0) }.joined(separator: "/")
                if let fu = URL(string: url + "/files/" + enc) { data = try? Data(contentsOf: fu) }
            }
            guard let d = data, d.count == size, LiveUpdate.sha(d) == p[0], (try? d.write(to: out)) != nil else {
                try? fm.removeItem(at: tmp); return false
            }
            if p[2] == "index.html" { hasIndex = true }
        }
        let fin = base.appendingPathComponent(String(v), isDirectory: true)
        try? fm.removeItem(at: fin)
        guard hasIndex, (try? fm.moveItem(at: tmp, to: fin)) != nil else { try? fm.removeItem(at: tmp); return false }
        lock.lock(); defer { lock.unlock() }
        var n = state()
        n[0] = v; n[1] = 0; n[2] = 0; save(n)
        // the folder in use stays until the switch; older ones go
        for name in (try? fm.contentsOfDirectory(atPath: base.path)) ?? [] where name != String(v) && name != String(inUseVersion) && name != "state.txt" {
            try? fm.removeItem(at: base.appendingPathComponent(name))
        }
        return true
    }

    static func safe(_ p: String) -> Bool {
        if p.isEmpty || p.hasPrefix("/") || p.contains("\\") || p.contains(":") { return false }
        for part in p.split(separator: "/", omittingEmptySubsequences: false) where part.isEmpty || part == "." || part == ".." { return false }
        return true
    }

    static func sha(_ d: Data) -> String {
        SHA256.hash(data: d).map { String(format: "%02x", $0) }.joined()
    }
}
