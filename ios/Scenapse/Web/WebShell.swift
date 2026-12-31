import SwiftUI
import UIKit
import WebKit

/// Owns the one web view for the whole app and keeps it in step with the recorder, the theme and
/// the viewer's text size.
@MainActor
final class AppModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    static let shared = AppModel()

    @Published private(set) var recording = false
    private var pocketPending = false
    @Published private(set) var lights = false
    @Published private(set) var status = WireStatus()
    /// A Scenapse server page (Account and data, Privacy, Terms, Help, Reset password) shown in a sheet over the app.
    @Published var serverPage: ServerPage?

    let bridge = WireBridge()
    private(set) lazy var webView: WKWebView = makeWebView()
    private var lastEmit = Date.distantPast
    private var emitPending = false

    static let houseDark = UIColor(red: 0x12 / 255.0, green: 0x08 / 255.0, blue: 0x09 / 255.0, alpha: 1)
    static let houseLight = UIColor(red: 0xFA / 255.0, green: 0xF1 / 255.0, blue: 0xEB / 255.0, alpha: 1)

    override init() {
        super.init()
        lights = UserDefaults.standard.bool(forKey: "lights")
        bridge.onTheme = { [weak self] on in self?.setLights(on) }
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(recorderChanged), name: Recorder.changed, object: nil)
        nc.addObserver(self, selector: #selector(textSizeChanged), name: UIContentSizeCategory.didChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(wentAway), name: UIApplication.didEnterBackgroundNotification, object: nil)
        nc.addObserver(self, selector: #selector(cameBack), name: UIApplication.willEnterForegroundNotification, object: nil)
        LiveUpdate.shared.checkSoon(force: true)
    }

    // MARK: live screen updates (LiveUpdate in AppSchemeHandler.swift)

    private var awaySince: Date?

    @objc private func wentAway() { awaySince = Date() }

    /// Back after 2+ minutes away: newer screens that were staged meanwhile switch in (never while recording),
    /// the same rule as the Android app. Then look for newer ones (at most every 6 hours).
    @objc private func cameBack() {
        let away = awaySince.map { Date().timeIntervalSince($0) } ?? 0
        awaySince = nil
        if away >= 120, !recording, LiveUpdate.shared.adoptStaged() { webView.reload() }
        LiveUpdate.shared.checkSoon()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView.url?.scheme == AppSchemeHandler.scheme { LiveUpdate.shared.markGood() }
    }

    private func makeWebView() -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(AppSchemeHandler(), forURLScheme: AppSchemeHandler.scheme)
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.dataDetectorTypes = []
        let ucc = cfg.userContentController
        ucc.addUserScript(WKUserScript(source: WireShim.source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // What "Report a bug" (shared/bugreport.js) cannot see from inside the page: the iPhone model, iOS version and
        // which app and screens build this is. Our own pages only, frames included (the welcome's framed landing).
        ucc.addUserScript(WKUserScript(source: AppModel.bugInfoScript(), injectionTime: .atDocumentStart, forMainFrameOnly: false))
        ucc.add(bridge, name: "wire")

        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        let bg = lights ? AppModel.houseLight : AppModel.houseDark
        wv.backgroundColor = bg
        wv.scrollView.backgroundColor = bg
        wv.scrollView.contentInsetAdjustmentBehavior = .never   // the pages place themselves with env(safe-area-inset-*)
        wv.allowsBackForwardNavigationGestures = true
        wv.navigationDelegate = self
        wv.uiDelegate = self
        if #available(iOS 16.4, *) {
            #if DEBUG
            wv.isInspectable = true   // Safari > Develop on a Mac can inspect debug builds
            #endif
        }
        bridge.webView = wv
        wv.pageZoom = AppModel.zoom(for: UIApplication.shared.preferredContentSizeCategory, screenWidth: screenWidth)
        wv.load(URLRequest(url: AppSchemeHandler.start))
        return wv
    }

    // MARK: text size

    /// Dynamic Type for the web layer. The pages are laid out in CSS pixels, so larger text sizes
    /// zoom the whole page (as Safari's page zoom does) rather than growing text inside fixed boxes,
    /// which is what would clip. The zoom stops where the page would get narrower than 350 CSS px,
    /// the narrowest width every V3 phone screen was checked at (an iPhone SE gets up to 1.07,
    /// a Pro Max up to 1.24).
    static func zoom(for c: UIContentSizeCategory, screenWidth: CGFloat) -> CGFloat {
        let wanted: CGFloat
        switch c {
        case .extraLarge: wanted = 1.06
        case .extraExtraLarge: wanted = 1.12
        case .extraExtraExtraLarge: wanted = 1.18
        case .accessibilityMedium, .accessibilityLarge, .accessibilityExtraLarge,
             .accessibilityExtraExtraLarge, .accessibilityExtraExtraExtraLarge: wanted = 1.24
        default: wanted = 1.0
        }
        let cap = max(1.0, screenWidth / 350)
        return min(wanted, cap)
    }

    private var screenWidth: CGFloat {
        let s = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen }.first
        let b = s?.bounds.size ?? CGSize(width: 375, height: 667)
        return min(b.width, b.height)   // portrait width
    }

    @objc private func textSizeChanged() {
        webView.pageZoom = AppModel.zoom(for: UIApplication.shared.preferredContentSizeCategory, screenWidth: screenWidth)
    }

    // MARK: theme

    private func setLights(_ on: Bool) {
        guard on != lights else { return }
        lights = on
        UserDefaults.standard.set(on, forKey: "lights")
        let bg = on ? AppModel.houseLight : AppModel.houseDark
        webView.backgroundColor = bg
        webView.scrollView.backgroundColor = bg
    }

    // MARK: recorder

    @objc private func recorderChanged() {
        let s = Recorder.shared.snapshot
        status = s
        // When the page asked for the double tap (Watch detected, Splice, Join), the page stays up until
        // this phone is armed; the proximity sensor turns the screen off in the pocket meanwhile.
        // A short delay before the black screen covers the page lets the page's own armKnock call land
        // right after start(), so the black screen never flashes up on the Watch detected screen.
        let pocket = s.on && (s.armed || !s.knockSession)
        if !pocket {
            if recording { recording = false; webView.isHidden = false }
        } else if !recording && !pocketPending {
            pocketPending = true
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 600_000_000)
                guard let self = self else { return }
                self.pocketPending = false
                let n = Recorder.shared.snapshot
                if n.on && (n.armed || !n.knockSession) && !self.recording {
                    self.recording = true
                    self.webView.isHidden = true   // nothing behind the black screen draws while recording
                }
            }
        }
        // the page polls too; events are capped at 4 a second
        if Date().timeIntervalSince(lastEmit) > 0.25 {
            lastEmit = Date()
            bridge.emit("status", s.dict())
        } else if !emitPending {
            emitPending = true
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 300_000_000)
                guard let self = self else { return }
                self.emitPending = false
                self.lastEmit = Date()
                self.bridge.emit("status", Recorder.shared.snapshot.dict())
            }
        }
    }

    func endWatch() { Recorder.shared.endWatch() }

    // MARK: bug reports

    static func bugInfoScript() -> String {
        var u = utsname()
        uname(&u)
        let machine = withUnsafeBytes(of: &u.machine) { raw in
            String(decoding: raw.prefix(while: { $0 != 0 }), as: UTF8.self)
        }
        let info = Bundle.main.infoDictionary ?? [:]
        let app = "app \(info["CFBundleShortVersionString"] as? String ?? "?") (\(info["CFBundleVersion"] as? String ?? "?"))"
        // the screens in use: built in, or a live update (LiveUpdate.root); name line plus the bundle number
        func line(_ f: String) -> String? {
            (try? String(contentsOf: LiveUpdate.shared.root.appendingPathComponent(f), encoding: .utf8))?
                .trimmingCharacters(in: .whitespacesAndNewlines)
        }
        let screens = [line("bundle-name.txt"), line("bundle-version.txt").map { "#" + $0 }].compactMap { $0 }.joined(separator: " ")
        let screensOr = screens.isEmpty ? "unknown" : screens
        let d: [String: String] = [
            "device": machine.isEmpty ? UIDevice.current.model : "\(UIDevice.current.model) (\(machine))",   // e.g. iPhone (iPhone17,1)
            "os": "iOS " + UIDevice.current.systemVersion,
            "version": app + ", screens " + screensOr,
            "surface": "ios",
        ]
        let json = (try? JSONSerialization.data(withJSONObject: d)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return "if(location.protocol==='scenapse:'){window.scBugInfo=Object.assign(\(json),window.scBugInfo||{});}"
    }

    // MARK: deep links (scenapse://join/CODE from the Splice QR page)

    private var launchLink = ""

    /// A link the app was opened with. The page asks for it once it loads (takeLaunchLink), and a page
    /// that is already open hears it as the "link" event.
    func open(_ url: URL) {
        guard url.scheme?.lowercased() == "scenapse" else { return }
        if url.host?.lowercased() == "app" {
            // scenapse://app/<page>: a server page sending the viewer back into the app (for example "Back to
            // Scenapse" after a password reset). Close the sheet and show that page of the app.
            serverPage = nil
            var page = String(url.path.drop(while: { $0 == "/" }))
            if page.isEmpty { page = "index.html" }
            if let f = url.fragment, !f.isEmpty { page += "#" + f }
            show(page)
            return
        }
        launchLink = url.absoluteString
        bridge.emit("link", ["url": launchLink])
    }

    /// Opens one of the app's own pages (a tapped REelVIEW or Splice notification). Only plain page names
    /// such as "room.html" or "cassette.html#id", never another site.
    func show(_ page: String) {
        guard page.range(of: "^[a-z-]+\\.html([?#][A-Za-z0-9=&#_.-]*)?$", options: .regularExpression) != nil,
              let url = URL(string: "scenapse://app/" + page) else { return }
        webView.load(URLRequest(url: url))
    }

    func takeLaunchLink() -> String {
        let s = launchLink
        launchLink = ""
        return s
    }

    // MARK: WKNavigationDelegate / WKUIDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() else { return .cancel }
        if scheme == AppSchemeHandler.scheme || scheme == "about" || scheme == "blob" || scheme == "data" { return .allow }
        // embedded frames load in place
        if let frame = navigationAction.targetFrame, !frame.isMainFrame { return .allow }
        // the viewer's own Scenapse server pages open in a sheet over the app, with Done to come back;
        // the app's page underneath stays as it was
        if AppModel.isScenapseServer(url) {
            serverPage = ServerPage(url: url)
            return .cancel
        }
        // anything else on the web opens in Safari
        _ = await UIApplication.shared.open(url, options: [:])
        return .cancel
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if url.scheme == AppSchemeHandler.scheme { webView.load(URLRequest(url: url)) }
            else if AppModel.isScenapseServer(url) { serverPage = ServerPage(url: url) }
            else { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }
}

/// SwiftUI wrapper. The web view is created once and reused.
struct WebContainer: UIViewRepresentable {
    @ObservedObject var model: AppModel

    func makeUIView(context: Context) -> WKWebView { model.webView }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        uiView.isHidden = model.recording
    }
}
