import Foundation
import UIKit
import UserNotifications

/// "Your REelVIEW is ready" and "Your Splice is ready" as local notifications (Dec 7 decision).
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
