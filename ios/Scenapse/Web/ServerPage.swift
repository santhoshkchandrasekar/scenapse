import SwiftUI
import WebKit

/// The Scenapse server's own pages (Account and data, Privacy, Terms, Help and feedback, Reset password) open in a
/// sheet over the app, with Done to come back. Apple asks that account deletion be reachable inside the app:
/// /account in this sheet is that place.
///
/// Signed-in pages get the viewer's website token from the recorder page as "#wt=..." in the address. The fragment
/// never leaves the phone; the page moves it into its own sessionStorage ("scenapse-web-token") and removes it from
/// the address. Only pages on the viewer's own Scenapse server open here; anything else goes to Safari.
struct ServerPage: Identifiable {
    let id = UUID()
    let url: URL
}

extension AppModel {
    /// The servers whose pages may open in the sheet: the hosted one, and the one this phone signed in to.
    static func isScenapseServer(_ url: URL) -> Bool {
        guard url.scheme?.lowercased() == "https", let host = url.host?.lowercased() else { return false }
        if host == "scenapse.fly.dev" { return true }
        if let s = Uploader.creds?.server, let h = URL(string: s)?.host?.lowercased(), h == host { return true }
        return false
    }
}

struct ServerPageView: View {
    let page: ServerPage
    let onDone: () -> Void
    @State private var loading = true

    var body: some View {
        NavigationStack {
            ServerWeb(page: page, loading: $loading)
                .ignoresSafeArea(edges: .bottom)
                .overlay { if loading { ProgressView() } }
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) { Button("Done", action: onDone) }
                }
        }
    }
}

private struct ServerWeb: UIViewRepresentable {
    let page: ServerPage
    @Binding var loading: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.navigationDelegate = context.coordinator
        wv.uiDelegate = context.coordinator
        wv.allowsBackForwardNavigationGestures = true
        wv.load(URLRequest(url: page.url))
        return wv
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let parent: ServerWeb
        init(_ p: ServerWeb) { parent = p }

        @MainActor
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = navigationAction.request.url else { return .cancel }
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "scenapse" {
                // back into the app from a server page (scenapse://app/<page>), or a Splice link (scenapse://join/CODE)
                AppModel.shared.serverPage = nil
                AppModel.shared.open(url)
                return .cancel
            }
            if scheme == "about" || scheme == "blob" || scheme == "data" { return .allow }
            if let f = navigationAction.targetFrame, !f.isMainFrame { return .allow }
            if AppModel.isScenapseServer(url) { return .allow }
            _ = await UIApplication.shared.open(url)
            return .cancel
        }
        /// A link that asks for a new window (target="_blank") opens in this same sheet; the policy above still applies.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
            return nil
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { parent.loading = false }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { parent.loading = false }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { parent.loading = false }
    }
}
