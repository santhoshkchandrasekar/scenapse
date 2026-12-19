import Foundation
import UIKit
import UserNotifications

/// Local notifications: "Your REelVIEW is ready", "Your Splice is ready" (Dec 7 decision), and since Dec 19 2026
/// "your Introspect is waiting", a seat kept for the viewer, and booked Watch reminders kept on iOS's own clock.
/// Every kind is opt-in on the server (Profile, Notifications); the page only hands over what was switched on.
///
/// The viewer opts in once at sign-up; the server only lists alerts for a phone whose viewer said yes, and the
/// page (app-bridge.js) hands each new one here. iOS is asked for permission the first time one arrives, so a
/// viewer who never opted in never sees the system prompt. These are local notifications: they only fire while
/// the app is open or was just left (real push needs the paid Apple Developer Program and an APNs sender).
/// A tap opens the app on the page the alert names (the Room, where the Rack shows it).
final class Alerts: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Alerts()
    private let center = UNUserNotificationCenter.current()
    private let key = "alerts-posted"
    private let planPrefix = "scenapse-plan-"

    /// Called once at launch so a tap on a notification reaches the app even when it was closed.
    func activate() { center.delegate = self }

    /// Post one notification per alert id, never the same id twice.
    func post(id: String, title: String, body: String, page: String, done: @escaping (Bool) -> Void) {
        guard !id.isEmpty, !title.isEmpty else { done(false); return }
        var posted = UserDefaults.standard.stringArray(forKey: key) ?? []
        if posted.contains(id) { done(true); return }
        allowed { [weak self] ok in
            guard let self, ok else { done(false); return }
            let c = UNMutableNotificationContent()
            c.title = title
            if !body.isEmpty { c.body = body }
            c.sound = .default
            c.userInfo = ["page": page]
            let req = UNNotificationRequest(identifier: "scenapse-alert-" + id, content: c, trigger: nil)
            self.center.add(req) { err in
                if err == nil {
                    posted.append(id)
                    UserDefaults.standard.set(Array(posted.suffix(100)), forKey: self.key)
                }
                done(err == nil)
            }
        }
    }

    /// "granted", "ask" (iOS has not been asked yet) or "denied": what Profile, Notifications shows for this phone.
    func state(_ done: @escaping (String) -> Void) {
        center.getNotificationSettings { s in
            switch s.authorizationStatus {
            case .authorized, .provisional, .ephemeral: done("granted")
            case .notDetermined: done("ask")
            default: done("denied")
            }
        }
    }

    /// Asks iOS if it was never asked, then answers like `state`.
    func request(_ done: @escaping (String) -> Void) {
        allowed { ok in done(ok ? "granted" : "denied") }
    }

    /// Booked Watch reminders, kept by iOS so they arrive with Scenapse closed. The whole list
    /// [{id, title, body, atMs, page}] replaces the one before it: a reminder no longer listed is called off.
    func schedule(_ list: [[String: Any]], done: @escaping (Int) -> Void) {
        let prefix = planPrefix
        let now = Date().timeIntervalSince1970 * 1000
        var rows: [(String, String, String, String, Double)] = []
        for o in list.prefix(40) {
            let id = o["id"] as? String ?? ""
            let title = o["title"] as? String ?? ""
            let at = (o["atMs"] as? NSNumber)?.doubleValue ?? 0
            if id.isEmpty || title.isEmpty || at <= now + 1000 { continue }
            rows.append((id, title, o["body"] as? String ?? "", o["page"] as? String ?? "room.html", at))
        }
        let plan = rows
        center.getPendingNotificationRequests { [weak self] reqs in
            guard let self else { done(0); return }
            let old = reqs.map { $0.identifier }.filter { $0.hasPrefix(prefix) }
            self.center.removePendingNotificationRequests(withIdentifiers: old)
            if plan.isEmpty { done(0); return }
            self.allowed { [weak self] ok in
                guard let self, ok else { done(0); return }
                for r in plan {
                    let c = UNMutableNotificationContent()
                    c.title = r.1
                    if !r.2.isEmpty { c.body = r.2 }
                    c.sound = .default
                    c.userInfo = ["page": r.3]
                    let wait = max(1, (r.4 - Date().timeIntervalSince1970 * 1000) / 1000)
                    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false)
                    self.center.add(UNNotificationRequest(identifier: prefix + r.0, content: c, trigger: trigger), withCompletionHandler: nil)
                }
                done(plan.count)
            }
        }
    }

    /// Asks iOS once; afterwards answers from the stored setting.
    func allowed(_ done: @escaping (Bool) -> Void) {
        center.getNotificationSettings { [weak self] s in
            switch s.authorizationStatus {
            case .authorized, .provisional, .ephemeral: done(true)
            case .notDetermined:
                self?.center.requestAuthorization(options: [.alert, .sound]) { ok, _ in done(ok) }
            default: done(false)
            }
        }
    }

    // The app is on screen: still show the banner, since the viewer may be on another page.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let page = response.notification.request.content.userInfo["page"] as? String ?? "room.html"
        Task { @MainActor in
            AppModel.shared.show(page)
            completionHandler()
        }
    }
}
