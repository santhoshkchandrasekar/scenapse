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
    }

    private func makeWebView() -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(AppSchemeHandler(), forURLScheme: AppSchemeHandler.scheme)
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.dataDetectorTypes = []
        let ucc = cfg.userContentController
        ucc.addUserScript(WKUserScript(source: WireShim.source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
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

    func endWatch() { Recorder.shared.stop() }

    // MARK: deep links (scenapse://join/CODE from the Splice QR page)

    private var launchLink = ""

    /// A link the app was opened with. The page asks for it once it loads (takeLaunchLink), and a page
    /// that is already open hears it as the "link" event.
    func open(_ url: URL) {
        guard url.scheme?.lowercased() == "scenapse", url.host?.lowercased() != "app" else { return }
        launchLink = url.absoluteString
        bridge.emit("link", ["url": launchLink])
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
        // embedded frames load in place; a page link to the web opens in Safari
        if let frame = navigationAction.targetFrame, !frame.isMainFrame { return .allow }
        _ = await UIApplication.shared.open(url, options: [:])
        return .cancel
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if url.scheme == AppSchemeHandler.scheme { webView.load(URLRequest(url: url)) }
            else { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        LiveUpdate.shared.markGood() // live web updates: this bundle loads, keep it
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
