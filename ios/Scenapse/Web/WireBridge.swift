import Foundation
import UIKit
import WebKit

/// The JavaScript side sees the same object the Android app gives it, `Capacitor.Plugins.WireRecorder`,
/// so the recorder page and the app bridge script run unchanged on both phones. The shim below is
/// injected before any page script; every call becomes a message to `WireBridge`, which answers
/// through `window.__wireReply(id, ok, value)`. Live updates arrive through `window.__wireEmit`.
enum WireShim {
    static let source = #"""
    (function () {
      if (window.__wireShim) return;
      window.__wireShim = true;
      var waiting = {}, n = 0, listeners = {};
      function call(p, m, a) {
        return new Promise(function (ok, no) {
          var id = ++n;
          waiting[id] = [ok, no];
          try { window.webkit.messageHandlers.wire.postMessage({ id: id, p: p, m: m, a: a || {} }); }
          catch (e) { delete waiting[id]; no(e); }
        });
      }
      window.__wireReply = function (id, good, value) {
        var w = waiting[id]; if (!w) return; delete waiting[id];
        if (good) w[0](value); else w[1](new Error(value || "Something went wrong"));
      };
      window.__wireEmit = function (ev, data, p) {
        (listeners[(p || "WireRecorder") + ":" + ev] || []).slice().forEach(function (cb) { try { cb(data); } catch (e) {} });
      };
      // One object per native plugin, shaped like Capacitor's: methods return promises, addListener(event, cb).
      function plugin(name, methods) {
        var P = {};
        methods.forEach(function (m) { P[m] = function (a) { return call(name, m, a); }; });
        P.addListener = function (ev, cb) {
          var key = name + ":" + ev;
          (listeners[key] = listeners[key] || []).push(cb);
          var h = { remove: function () { listeners[key] = (listeners[key] || []).filter(function (x) { return x !== cb; }); return Promise.resolve(); } };
          var pr = Promise.resolve(h); pr.remove = h.remove; return pr;
        };
        return P;
      }
      window.Capacitor = {
        isNativePlatform: function () { return true; },
        getPlatform: function () { return "ios"; },
        Plugins: {
          WireRecorder: plugin("WireRecorder", ["start", "stop", "status", "batteryStatus", "openBatterySettings", "bodySources",
            "scanHeartRate", "setHeartRate", "forgetHeartRate", "watchStatus", "openSettings",
            "armKnock", "disarmKnock", "setArmed", "knockLog", "shareKnockLog", "takeLaunchLink", "postAlert",
            "alertPermission", "requestAlertPermission", "scheduleAlerts",
            "setConsent", "signedOut", "signOut", "openExternal", "appInfo"]),
          WireSpeech: plugin("WireSpeech", ["available", "start", "stop", "abort"])
        }
      };
      document.documentElement.classList.add("sc-ios");
      // Tell the app which theme the page shows, so the status bar and the edges match it.
      function theme() {
        var on = document.documentElement.classList.contains("lights");
        if (on !== window.__wireLights) {
          window.__wireLights = on;
          try { window.webkit.messageHandlers.wire.postMessage({ id: 0, p: "App", m: "theme", a: { lights: on } }); } catch (e) {}
        }
      }
      new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      document.addEventListener("DOMContentLoaded", theme);
    })();
    """#
}

/// The viewer's recording choices from the consent step (GET/POST /api/me/consent), as the page last passed them.
/// Pulse off: no HealthKit heart-rate ask, no strap, and the watch records wrist motion only.
/// Never set (a server without the consent step): pulse on, as before Dec 8.
enum Consent {
    static var pulse: Bool {
        get { UserDefaults.standard.object(forKey: "consent-pulse") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "consent-pulse") }
    }
}

@MainActor
final class WireBridge: NSObject, WKScriptMessageHandler {
    weak var webView: WKWebView?
    var onTheme: ((Bool) -> Void)?
    private lazy var speech: WireSpeech = {
        let sp = WireSpeech()
        sp.emit = { [weak self] ev, data in self?.emit(ev, data, plugin: "WireSpeech") }
        return sp
    }()

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let m = body["m"] as? String else { return }
        let id = (body["id"] as? NSNumber)?.intValue ?? 0
        let a = body["a"] as? [String: Any] ?? [:]
        let p = body["p"] as? String ?? "WireRecorder"
        if p == "WireSpeech" {
            speechCall(m, a) { [weak self] ok, value in
                guard id > 0 else { return }
                self?.reply(id, ok, value)
            }
            return
        }
        handle(m, a) { [weak self] ok, value in
            guard id > 0 else { return }
            self?.reply(id, ok, value)
        }
    }

    /// `done(ok, value)`: value is a JSON-able object when ok, or an error message.
    private func handle(_ m: String, _ a: [String: Any], done: @escaping (Bool, Any) -> Void) {
        let rec = Recorder.shared
        switch m {
        case "start":
            let server = a["server"] as? String ?? ""
            let token = a["token"] as? String ?? ""
            let wid = (a["watchId"] as? NSNumber)?.int64Value
            if let p = a["pulse"] as? Bool { Consent.pulse = p }
            if let err = rec.start(server: server, token: token, watchId: wid) { done(false, err) }
            else { var d = rec.snapshot.dict(); d["on"] = true; done(true, d) }
        case "stop":
            rec.stop()
            done(true, rec.snapshot.dict())
        case "setConsent":
            // after the consent step: remember the pulse choice, and send any chunks the server was holding for it
            if let p = a["pulse"] as? Bool { Consent.pulse = p }
            if !Consent.pulse { HeartRateStrap.shared.disconnect() }
            Uploader.consentHeld = false
            Uploader.shared.kick()
            done(true, NSNull())
        case "signedOut":
            // A 401 on the phone token: every token was revoked (password reset or account deleted). Stop, forget the
            // sign-in, and drop the chunks that can never be sent now (once the recorder has written its last one).
            KnockDetector.shared.disarm()
            rec.stop()
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { Uploader.shared.kick { Uploader.forget() } }
            done(true, NSNull())
        case "signOut":
            // The viewer signed out on purpose (Profile sheet or the recorder page). Send what is waiting first, with
            // the sign-in still good, then forget the sign-in. Anything that still could not go up (offline) stays on
            // the phone and goes up after the next sign-in; nothing is deleted here.
            if rec.snapshot.on { done(false, "End the Watch first."); return }
            KnockDetector.shared.disarm()
            Uploader.shared.kick {
                Uploader.forgetSignIn()
                let waiting = ChunkStore.waitingCount
                DispatchQueue.main.async { done(true, ["waiting": waiting]) }
            }
        case "openExternal":
            // "Open Scenapse on the web": the phone's own browser (Safari), never the in-app sheet. https only.
            guard let s = a["url"] as? String, let u = URL(string: s), u.scheme?.lowercased() == "https" else {
                done(false, "Not a web address."); return
            }
            UIApplication.shared.open(u, options: [:]) { ok in done(ok, ok ? NSNull() : "Safari did not open.") }
        case "appInfo":
            // "Update available" (app-early.js): this build's number, compared with GET /api/app/latest -> ios.build.
            // CFBundleVersion is CURRENT_PROJECT_VERSION in Config/Scenapse.xcconfig, a yyyymmddHH stamp (UTC) per zip.
            let info = Bundle.main.infoDictionary ?? [:]
            let build = Int((info["CFBundleVersion"] as? String) ?? "") ?? 0
            done(true, ["versionCode": build, "versionName": (info["CFBundleShortVersionString"] as? String) ?? "",
                        "nativeLevel": LiveUpdate.nativeLevel])
        case "status":
            var d = rec.snapshot.dict()
            d["knockPeaks"] = KnockDetector.shared.recentPeaks().joined(separator: "\n")
            done(true, d)
        case "armKnock":
            let window = (a["windowMs"] as? NSNumber)?.intValue ?? 120_000
            let wid = (a["watchId"] as? NSNumber)?.int64Value ?? -1
            let err = KnockDetector.shared.arm(windowMs: window, onKnock: { result in
                Task { @MainActor [weak self] in
                    Recorder.shared.setKnock(waiting: false, armed: true)
                    Recorder.shared.postArm(watchId: wid, how: "knock")
                    self?.emit("knock", result)
                }
            }, onEnd: { reason in
                Task { @MainActor [weak self] in
                    Recorder.shared.setKnock(waiting: false)
                    self?.emit("knockEnd", ["reason": reason])
                }
            })
            if let err = err { done(false, err) } else { rec.setKnock(waiting: true, armed: false, session: true); done(true, NSNull()) }
        case "disarmKnock":
            KnockDetector.shared.disarm()
            rec.setKnock(waiting: false)
            done(true, NSNull())
        case "setArmed":
            // Start now: the page has POSTed /arm itself. Stop listening and let the black screen come up.
            KnockDetector.shared.disarm()
            rec.setKnock(waiting: false, armed: true)
            done(true, NSNull())
        case "knockLog":
            done(true, ["text": KnockDetector.shared.logText()])
        case "shareKnockLog":
            shareKnockLog()
            done(true, NSNull())
        case "takeLaunchLink":
            done(true, ["url": AppModel.shared.takeLaunchLink()])
        case "postAlert":
            // {id, title, body, page}: one local notification per alert id (opt-in decided on the server)
            Alerts.shared.post(id: a["id"] as? String ?? "", title: a["title"] as? String ?? "",
                               body: a["body"] as? String ?? "", page: a["page"] as? String ?? "room.html") { ok in
                Task { @MainActor in done(true, ["posted": ok]) }
            }
        case "alertPermission":
            Alerts.shared.state { st in
                Task { @MainActor in done(true, ["state": st]) }
            }
        case "requestAlertPermission":
            Alerts.shared.request { st in
                Task { @MainActor in done(true, ["state": st]) }
            }
        case "scheduleAlerts":
            // {alerts: [{id, title, body, atMs, page}]}: the whole list of booked Watch reminders
            Alerts.shared.schedule(a["alerts"] as? [[String: Any]] ?? []) { n in
                Task { @MainActor in done(true, ["set": n]) }
            }
        case "batteryStatus":
            UIDevice.current.isBatteryMonitoringEnabled = true
            let d = UIDevice.current
            done(true, ["unrestricted": true, "maker": "Apple",
                        "level": d.batteryLevel < 0 ? -1 : Int((d.batteryLevel * 100).rounded()),
                        "charging": d.batteryState == .charging || d.batteryState == .full,
                        "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled])
        case "openBatterySettings", "openSettings":
            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
            done(true, NSNull())
        case "bodySources", "watchStatus":
            let s = rec.snapshot
            let watch = WatchLink.shared.state
            // Ask for HealthKit here, on the Ready screen, so the one-time sheet never appears after WIRE up.
            if (watch["installed"] as? Bool) == true { WatchLink.shared.authorizeOnce() }
            done(true, ["hrName": HeartRateStrap.savedName,
                        "hrAddress": HeartRateStrap.savedId?.uuidString ?? "",
                        "headTracker": s.headOn,
                        "headTrackerSupported": HeadMotion.available,
                        "watch": watch])
        case "scanHeartRate":
            HeartRateStrap.shared.scan { list, err in
                DispatchQueue.main.async {
                    if let err = err { done(false, err) } else { done(true, ["devices": list]) }
                }
            }
        case "setHeartRate":
            let id = a["address"] as? String ?? ""
            let name = a["name"] as? String ?? ""
            if HeartRateStrap.save(id: id, name: name) { done(true, NSNull()) } else { done(false, "Not a sensor id.") }
        case "forgetHeartRate":
            HeartRateStrap.forget()
            done(true, NSNull())
        case "theme":
            onTheme?((a["lights"] as? Bool) ?? false)
            done(true, NSNull())
        default:
            done(false, "Unknown call: " + m)
        }
    }

    private func speechCall(_ m: String, _ a: [String: Any], done: @escaping (Bool, Any) -> Void) {
        switch m {
        case "available": done(true, speech.available())
        case "start":
            let lang = a["lang"] as? String ?? "en-US"
            done(true, NSNull())
            Task { @MainActor in await self.speech.start(lang: lang) }
        case "stop": speech.stop(); done(true, NSNull())
        case "abort": speech.abort(); done(true, NSNull())
        default: done(false, "Unknown call: " + m)
        }
    }

    /// The double tap tuning log, through the share sheet (AirDrop, Files, Mail).
    private func shareKnockLog() {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("scenapse-knock-log.csv")
        try? KnockDetector.shared.logText().write(to: url, atomically: true, encoding: .utf8)
        guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first,
              var top = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController ?? scene.windows.first?.rootViewController else { return }
        while let next = top.presentedViewController { top = next }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = top.view
        top.present(sheet, animated: true)
    }

    private func reply(_ id: Int, _ ok: Bool, _ value: Any) {
        let json = WireBridge.json(value)
        webView?.evaluateJavaScript("window.__wireReply && window.__wireReply(\(id), \(ok ? "true" : "false"), \(json))", completionHandler: nil)
    }

    func emit(_ event: String, _ value: Any, plugin: String = "WireRecorder") {
        let json = WireBridge.json(value)
        let ev = WireBridge.json(event)
        let p = WireBridge.json(plugin)
        webView?.evaluateJavaScript("window.__wireEmit && window.__wireEmit(\(ev), \(json), \(p))", completionHandler: nil)
    }

    /// Any value as a JavaScript literal (strings are quoted and escaped by the JSON encoder).
    static func json(_ v: Any) -> String {
        if v is NSNull { return "null" }
        if JSONSerialization.isValidJSONObject(v), let d = try? JSONSerialization.data(withJSONObject: v),
           let s = String(data: d, encoding: .utf8) { return s }
        // a bare string, number or bool: wrap it in an array, encode, and strip the brackets
        if JSONSerialization.isValidJSONObject([v]), let d = try? JSONSerialization.data(withJSONObject: [v]),
           let s = String(data: d, encoding: .utf8), s.count >= 2 { return String(s.dropFirst().dropLast()) }
        return "null"
    }
}
