import SwiftUI
import WatchKit
import HealthKit

final class WatchDelegate: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() {
        PhoneLink.shared.activate()
        WorkoutRecorder.shared.authorize()   // the first open asks for Health access, so a later WIRE up starts at once
    }

    /// The app crashed during a Watch and watchOS has started it again: take the workout session back.
    func handleActiveWorkoutRecovery() {
        WorkoutRecorder.shared.recover()
    }

    /// WIRE up on the iPhone launches this app with a workout configuration (HealthKit startWatchApp).
    func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
        DispatchQueue.main.async { WorkoutRecorder.shared.start() }
    }
}

@main
struct ScenapseWatchApp: App {
    @WKApplicationDelegateAdaptor(WatchDelegate.self) private var delegate

    var body: some Scene {
        WindowGroup {
            WatchHome(rec: WorkoutRecorder.shared)
        }
    }
}

/// One screen. Idle: what to do. Recording: the pulse, the time, and End.
struct WatchHome: View {
    @ObservedObject var rec: WorkoutRecorder
    @State private var confirmEnd = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false

    private let peach = Color(red: 1.0, green: 0.69, blue: 0.557)   // #FFB08E
    private let velvet = Color(red: 0.784, green: 0.157, blue: 0.243) // #C8283E

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if rec.on { recording } else { idle }
                if !rec.note.isEmpty {
                    Text(rec.note)
                        .font(.footnote)
                        .foregroundStyle(peach)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 4)
        }
        .confirmationDialog("End this Watch?", isPresented: $confirmEnd, titleVisibility: .visible) {
            Button("End Watch", role: .destructive) { rec.stop() }
            Button("Keep recording", role: .cancel) {}
        }
    }

    private var idle: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text("Scenapse")
                    .font(.headline)
                Spacer(minLength: 4)
                // the version, small (docs/VERSIONS.md): same MARKETING_VERSION and build as the iPhone app
                Text("v\(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "?")")
                    .font(.system(size: 10))
                    .foregroundStyle(.tertiary)
            }
            Text(WorkoutRecorder.pulseAllowed ? "Start a Watch on your iPhone. This watch records your pulse and wrist by itself." : "Start a Watch on your iPhone. This watch records your wrist movement by itself.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            Button {
                rec.start()
            } label: {
                Text("WIRE up here").frame(maxWidth: .infinity)
            }
            .tint(velvet)
            .accessibilityHint("Starts recording on the watch only")
        }
    }

    private var recording: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Circle()
                    .fill(peach)
                    .frame(width: 7, height: 7)
                    .opacity(reduceMotion ? 0.6 : (pulse ? 0.9 : 0.25))
                    .animation(reduceMotion ? nil : .easeInOut(duration: 1.6).repeatForever(autoreverses: true), value: pulse)
                    .onAppear { pulse = true }
                Text("WIREd · Recording")
                    .font(.system(.caption2, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Wired. Recording.")

            if WorkoutRecorder.pulseAllowed {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(rec.bpm > 0 ? "\(rec.bpm)" : "--")
                        .font(.system(.largeTitle, design: .rounded).weight(.semibold))
                        .monospacedDigit()
                    Text("bpm")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                .accessibilityElement(children: .combine)
            } else {
                Text("Wrist movement only. Pulse is off.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if let t = rec.startedAt {
                Text(t, style: .timer)
                    .font(.system(.footnote, design: .monospaced))
                    .foregroundStyle(.secondary)
            }

            Button(role: .destructive) {
                confirmEnd = true
            } label: {
                Text("End").frame(maxWidth: .infinity)
            }
            .padding(.top, 4)
        }
    }
}
