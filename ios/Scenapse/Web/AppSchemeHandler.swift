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

    private let root: URL = (LiveUpdate.shared.activeDir()
        ?? Bundle.main.resourceURL!.appendingPathComponent("www", isDirectory: true)).standardizedFileURL

    override init() {
        super.init()
        DispatchQueue.global(qos: .utility).async { _ = LiveUpdate.shared.check() } // a newer bundle starts on the next launch
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL)); return
        }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        // only files inside www
        guard file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1",
                                    headerFields: ["Content-Type": "text/plain; charset=utf-8"])!
            urlSchemeTask.didReceive(r)
            urlSchemeTask.didReceive(Data("Not found".utf8))
            urlSchemeTask.didFinish()
            return
        }
        let headers = ["Content-Type": AppSchemeHandler.mime(file.pathExtension),
                       "Content-Length": String(data.count),
                       "Cache-Control": "no-cache"]
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        urlSchemeTask.didReceive(r)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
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
        default:
            return UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}

/// Live web updates: the app's screens (the www folder) can be replaced from the Scenapse host
/// without installing a new app. Same rules and file format as android LiveUpdate.java
/// (docs/UPDATES.md at the top of the repository):
///   <base>/manifest.txt   line 1 "scenapse-bundle 1 <version> <min_native>", then "<sha256> <size> <path>"
///   <base>/files/<path>
/// A bundle is taken only if it is newer than the built-in screens and the live copy, and this
/// app's native level is at least min_native. Every file is checked against its sha256, all or
/// nothing. It starts on the next launch; if it fails to load twice it is dropped for good.
final class LiveUpdate {
    /// Raise by one whenever the native side gains something the web screens start to rely on.
    static let nativeLevel = 1
    static let shared = LiveUpdate()

    private let base: URL
    private let url: String
    private let bundled: Int
    private let lock = NSLock()
    private let fm = FileManager.default

    private init() {
        base = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("live-web", isDirectory: true)
        // ScenapseHost in Info.plist comes from SCENAPSE_HOST in Config/Scenapse.xcconfig (no https://; empty = off)
        let host = ((Bundle.main.object(forInfoDictionaryKey: "ScenapseHost") as? String) ?? "").trimmingCharacters(in: .whitespaces)
        url = host.isEmpty ? "" : "https://" + host + "/app-bundle/ios"
        let v = Bundle.main.resourceURL!.appendingPathComponent("www/bundle-version.txt")
        bundled = Int(((try? String(contentsOf: v, encoding: .utf8)) ?? "0").trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0
    }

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

    /// Call once per launch, before the web view starts. The folder to serve, or nil for the built-in screens.
    func activeDir() -> URL? {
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

    /// Call when a page finished loading.
    func markGood() {
        lock.lock(); defer { lock.unlock() }
        var s = state()
        if s[0] != 0 && s[2] == 0 { s[2] = 1; s[1] = 0; save(s) }
    }

    /// Run off the main thread. True when a newer bundle is staged for the next launch.
    func check() -> Bool {
        if url.isEmpty { return false }
        guard let mu = URL(string: url + "/manifest.txt"), let md = try? Data(contentsOf: mu), md.count < 1_048_576,
              let text = String(data: md, encoding: .utf8) else { return false }
        let lines = text.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        guard let first = lines.first else { return false }
        let h = first.split(separator: " ")
        guard h.count >= 4, h[0] == "scenapse-bundle", h[1] == "1", let v = Int(h[2]), let need = Int(h[3]) else { return false }
        lock.lock(); let s = state(); lock.unlock()
        if v <= bundled || v <= s[0] || v == s[3] || need > LiveUpdate.nativeLevel { return false }
        let cur: URL? = s[0] == 0 ? nil : base.appendingPathComponent(String(s[0]), isDirectory: true)
        let tmp = base.appendingPathComponent("\(v).tmp", isDirectory: true)
        try? fm.removeItem(at: tmp)
        var hasIndex = false
        for ln in lines.dropFirst() {
            let p = ln.split(separator: " ", maxSplits: 2).map(String.init)
            guard p.count == 3, let size = Int(p[1]), LiveUpdate.safe(p[2]) else { try? fm.removeItem(at: tmp); return false }
            let out = tmp.appendingPathComponent(p[2])
            try? fm.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
            var data: Data? = nil
            if let c = cur, let old = try? Data(contentsOf: c.appendingPathComponent(p[2])), old.count == size, LiveUpdate.sha(old) == p[0] {
                data = old
            } else {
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
        var n = state(); let was = n[0]
        n[0] = v; n[1] = 0; n[2] = 0; save(n)
        // the folder in use this launch stays until the next check; older ones go
        for name in (try? fm.contentsOfDirectory(atPath: base.path)) ?? [] where name != String(v) && name != String(was) && name != "state.txt" {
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
