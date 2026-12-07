import AVFoundation
import Foundation
import Speech

/// Hold to talk (Booth, SpliceCast). Same JS contract as the Android WireSpeech plugin:
/// available() / start({lang}) / stop() / abort(); events "result" {text, final}, "end" {}, "error" {code, message}.
/// app-early.js wraps it as window.SpeechRecognition so the V3 pages run unchanged.
///
/// Recognition runs on the iPhone only (requiresOnDeviceRecognition): the hand-off's rule is that
/// audio never leaves the phone, only the words do. If this iPhone cannot recognise the language on
/// device, start() reports "unavailable" instead of sending audio to a server.
@MainActor
final class WireSpeech {
    /// Sends an event to the page: (event, data).
    var emit: ((String, [String: Any]) -> Void)?

    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var lastText = ""
    private var delivered = false
    private var session = 0          // so a late callback from an earlier hold never ends the current one

    func available() -> [String: Any] {
        let r = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
        let mic = AVAudioApplication.shared.recordPermission == .granted
        return ["available": (r?.isAvailable ?? false) && (r?.supportsOnDeviceRecognition ?? false),
                "mic": mic && SFSpeechRecognizer.authorizationStatus() == .authorized]
    }

    func start(lang: String) async {
        // First use: the two one-time questions (microphone, then speech recognition).
        let micOK = await AVAudioApplication.requestRecordPermission()
        guard micOK else { fail("not-allowed", "Microphone not allowed. Turn it on in Settings, Scenapse."); return }
        let speechOK = await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0 == .authorized) }
        }
        guard speechOK else { fail("not-allowed", "Speech recognition not allowed. Turn it on in Settings, Scenapse."); return }

        guard let rec = SFSpeechRecognizer(locale: Locale(identifier: lang.isEmpty ? "en-US" : lang)) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US")),
              rec.isAvailable, rec.supportsOnDeviceRecognition else {
            fail("unavailable", "This iPhone can't recognise speech on the phone itself. You can type instead.")
            return
        }

        release()
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.requiresOnDeviceRecognition = true
        req.shouldReportPartialResults = false
        req.taskHint = .dictation
        request = req
        lastText = ""
        delivered = false
        session += 1

        do {
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker, .allowBluetooth])
            try audio.setActive(true, options: .notifyOthersOnDeactivation)
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format, block: WireSpeech.tap(req))
            engine.prepare()
            try engine.start()
        } catch {
            fail("audio-capture", "The microphone could not start.")
            return
        }

        task = rec.recognitionTask(with: req, resultHandler: WireSpeech.handler(self, session))
    }

    // The audio tap and the result handler run on the system's own queues, so they are built outside
    // the main actor and hop back to it.
    nonisolated private static func tap(_ req: SFSpeechAudioBufferRecognitionRequest) -> AVAudioNodeTapBlock {
        return { buffer, _ in req.append(buffer) }
    }

    nonisolated private static func handler(_ owner: WireSpeech, _ sid: Int) -> (SFSpeechRecognitionResult?, Error?) -> Void {
        return { [weak owner] result, error in
            let text = result?.bestTranscription.formattedString ?? ""
            let done = (result?.isFinal ?? false) || error != nil
            Task { @MainActor in
                guard let owner = owner, owner.session == sid else { return }
                if !text.isEmpty { owner.lastText = text }
                if done { owner.finish() }
            }
        }
    }

    /// Let go: stop listening and deliver what was heard.
    func stop() {
        guard request != nil else { emit?("end", [:]); return }
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        // The final result normally follows within a second; never leave the page waiting.
        let sid = session
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            if let self = self, self.session == sid { self.finish() }
        }
    }

    func abort() {
        task?.cancel()
        release()
        emit?("end", [:])
    }

    private func finish() {
        guard !delivered, request != nil else { return }
        delivered = true
        let text = lastText.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.isEmpty { emit?("error", ["code": "no-speech", "message": "Nothing was heard."]) }
        else { emit?("result", ["text": text, "final": true]) }
        release()
        emit?("end", [:])
    }

    private func fail(_ code: String, _ message: String) {
        emit?("error", ["code": code, "message": message])
        emit?("end", [:])
    }

    private func release() {
        if engine.isRunning { engine.stop() }
        engine.inputNode.removeTap(onBus: 0)
        task?.cancel()
        task = nil
        request = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
