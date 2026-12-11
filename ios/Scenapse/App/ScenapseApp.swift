import SwiftUI
import UIKit

@main
struct ScenapseApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        WindowGroup {
            RootView(model: AppModel.shared)
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        WatchLink.shared.activate()
        Alerts.shared.activate()
        _ = Recorder.shared
        // chunks left from an earlier Watch (no signal, app closed) go up as soon as the app opens
        Uploader.shared.kick()
        return true
    }
}

/// The Scenapse site fills the screen; while a Watch records, the black recording screen covers it.
struct RootView: View {
    @ObservedObject var model: AppModel

    var body: some View {
        ZStack {
            Color(uiColor: model.lights ? AppModel.houseLight : AppModel.houseDark)
                .ignoresSafeArea()
            WebContainer(model: model)
                .ignoresSafeArea()
            if model.recording {
                PocketView(model: model)
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.35), value: model.recording)
        .preferredColorScheme(model.recording ? .dark : (model.lights ? .light : .dark))
        .onOpenURL { url in model.open(url) }
        .sheet(item: $model.serverPage) { page in
            ServerPageView(page: page) { model.serverPage = nil }
                .preferredColorScheme(model.lights ? .light : .dark)
        }
    }
}
