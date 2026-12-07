import SwiftUI
import UIKit

/// The recording screen (decided Nov 23): pure black, one dim line "WIREd · Recording", a slow
/// pulsing dot, press and hold to end. Pure black pixels are off on an OLED iPhone, the brightness
/// goes to its lowest, and when the phone is in a pocket the proximity sensor turns the screen off.
struct PocketView: View {
    @ObservedObject var model: AppModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false
    @State private var holding = false

    private let peach = Color(red: 1.0, green: 0.69, blue: 0.557)          // #FFB08E
    private let blush = Color(red: 0.953, green: 0.89, blue: 0.878)         // #F3E3E0
    private let red = Color(red: 0.784, green: 0.157, blue: 0.243)          // #C8283E

    var body: some View {
        ZStack {
            Color.black
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture { ScreenKeeper.shared.peek() }
                .accessibilityHidden(true)

            VStack(spacing: 16) {
                HStack(spacing: 10) {
                    Circle()
                        .fill(peach)
                        .frame(width: 8, height: 8)
                        .opacity(reduceMotion ? 0.45 : (pulse ? 0.6 : 0.15))
                        .scaleEffect(reduceMotion ? 1 : (pulse ? 1 : 0.8))
                        .animation(reduceMotion ? nil : .easeInOut(duration: 1.6).repeatForever(autoreverses: true), value: pulse)
                    // The viewer paused WIREing on the laptop: the film plays on, these minutes are left out of the Reel.
                    Text(model.status.wirePaused ? "WIRE paused" : "WIREd · Recording")
                        .font(.system(.footnote, design: .monospaced))
                        .tracking(1.5)
                        .foregroundColor(blush.opacity(0.32))
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel(model.status.wirePaused ? "Wire paused." : "Wired. Recording.")

                Text(meta)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundColor(blush.opacity(0.22))
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(minHeight: 34)
            }
            .padding(.horizontal, 24)
            .dynamicTypeSize(...DynamicTypeSize.accessibility3)

            VStack {
                Spacer()
                holdBar
                    .padding(.horizontal, 24)
                    .padding(.bottom, 32)
            }
            .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .onAppear {
            pulse = true
            ScreenKeeper.shared.recordingScreen(true)
        }
        .onDisappear { ScreenKeeper.shared.recordingScreen(false) }
    }

    private var holdBar: some View {
        ZStack(alignment: .leading) {
            GeometryReader { g in
                Rectangle()
                    .fill(red.opacity(0.35))
                    .frame(width: holding ? g.size.width : 0)
                    .animation(holding ? .linear(duration: 2) : .easeOut(duration: 0.15), value: holding)
            }
            Text(holding ? "Keep holding" : "Press and hold to end the Watch")
                .font(.subheadline)
                .foregroundColor(blush.opacity(0.35))
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .padding(.horizontal, 16)
        }
        .frame(maxWidth: .infinity, minHeight: 56)
        .clipShape(Capsule())
        .overlay(Capsule().stroke(blush.opacity(0.12), lineWidth: 1))
        .contentShape(Capsule())
        .onLongPressGesture(minimumDuration: 2, maximumDistance: 60, perform: {
            holding = false
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            model.endWatch()
        }, onPressingChanged: { pressing in
            holding = pressing
            if pressing { ScreenKeeper.shared.peek() }
        })
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("End the Watch")
        .accessibilityHint("Ends the recording")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { model.endWatch() }
    }

    /// Minutes, chunks sent, and the other body sources. Changes about once a minute, so it costs nothing.
    private var meta: String {
        let s = model.status
        var lines: [String] = []
        if s.rows == 0 {
            lines.append("Starting")
        } else {
            let mins = max(0, (WireCSV.nowMs() - s.startedMs - s.pausedMs) / 60_000)
            var l = "\(mins) min  ·  \(s.sent) sent"
            if s.pending > 0 { l += ", \(s.pending) waiting" }
            lines.append(l)
        }
        if s.wirePaused { lines.append("Paused on the laptop. These minutes stay out of the Reel.") }
        var extra: [String] = []
        if s.watchBpm > 0 { extra.append("watch \(s.watchBpm) bpm") }
        if s.hrState == "on" { extra.append("strap \(s.hrBpm) bpm") } else if !s.hrName.isEmpty { extra.append("strap " + s.hrState) }
        if s.headOn { extra.append("AirPods") }
        if !extra.isEmpty { lines.append(extra.joined(separator: "  ·  ")) }
        if !s.lastError.isEmpty { lines.append(s.lastError) }
        return lines.joined(separator: "\n")
    }
}

/// Screen state while recording: never auto-lock, lowest brightness, proximity blanking in a pocket.
@MainActor
final class ScreenKeeper {
    static let shared = ScreenKeeper()

    private var savedBrightness: CGFloat?
    private var on = false
    private var peekTask: Task<Void, Never>?
    private var nearAtBackground = false

    /// Proximity blanking is turned off for good if it ever took the app off screen (checked on return).
    private var proximityAllowed: Bool {
        get { !UserDefaults.standard.bool(forKey: "proximityOff") }
        set { UserDefaults.standard.set(!newValue, forKey: "proximityOff") }
    }

    private init() {
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { ScreenKeeper.shared.background() }
        }
        nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { ScreenKeeper.shared.active() }
        }
    }

    private var screen: UIScreen? {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen }.first
    }

    func recordingScreen(_ show: Bool) {
        guard show != on else { return }
        on = show
        UIApplication.shared.isIdleTimerDisabled = show   // an auto-lock would stop the motion sensors
        if show {
            if savedBrightness == nil { savedBrightness = screen?.brightness }
            screen?.brightness = 0
            UIDevice.current.isProximityMonitoringEnabled = proximityAllowed
        } else {
            peekTask?.cancel()
            UIDevice.current.isProximityMonitoringEnabled = false
            if let b = savedBrightness { screen?.brightness = b }
            savedBrightness = nil
        }
    }

    /// A tap lifts the brightness for a few seconds so the viewer can read the screen.
    func peek() {
        guard on, let b = savedBrightness else { return }
        screen?.brightness = max(0.35, min(b, 0.6))
        peekTask?.cancel()
        peekTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 6_000_000_000)
            guard let self = self, !Task.isCancelled, self.on else { return }
            self.screen?.brightness = 0
        }
    }

    private func background() {
        nearAtBackground = on && UIDevice.current.isProximityMonitoringEnabled && UIDevice.current.proximityState
    }

    private func active() {
        if nearAtBackground {
            // the pocket blanking took the app off screen on this iPhone: never use it again
            proximityAllowed = false
            UIDevice.current.isProximityMonitoringEnabled = false
        }
        nearAtBackground = false
        if on { screen?.brightness = 0 }
    }
}
