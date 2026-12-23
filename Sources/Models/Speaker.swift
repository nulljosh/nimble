import AVFoundation
import Observation

/// Listen: reads an answer aloud with the system voice, on the device. One answer at a time;
/// a second tap, a new answer or leaving the card stops it.
@MainActor @Observable
final class Speaker: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = Speaker()

    /// The text being read now, or nil when quiet. The card compares it with its own text to show Stop.
    private(set) var speaking: String?
    @ObservationIgnored private let synth = AVSpeechSynthesizer()

    /// Reads in Samantha's voice when on, for English only. Set from the Mac's Settings.
    var samanthaVoice = false
    /// Apple's on-device voice named Samantha. It ships with macOS, so reading with it needs no network.
    static let samanthaIdentifier = "com.apple.voice.compact.en-US.Samantha"
    /// Settings offers the Samantha voice only when this Mac has it.
    static var samanthaInstalled: Bool { AVSpeechSynthesisVoice(identifier: samanthaIdentifier) != nil }

    override init() {
        super.init()
        synth.delegate = self
    }

    /// The voice for the next answer: Samantha when chosen and the phone's language is English, else the system voice.
    func voice() -> AVSpeechSynthesisVoice? {
        let language = Locale.preferredLanguages.first
        if samanthaVoice, language?.hasPrefix("en") == true,
           let samantha = AVSpeechSynthesisVoice(identifier: Self.samanthaIdentifier) {
            return samantha
        }
        return AVSpeechSynthesisVoice(language: language)
    }

    /// Starts reading `text`, or stops when that same text is already playing.
    func toggle(_ text: String) {
        if speaking == text { stop(); return }
        synth.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: text)
        u.voice = voice()
        speaking = text
        synth.speak(u)
    }

    func stop() {
        synth.stopSpeaking(at: .immediate)
        speaking = nil
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
        let done = u.speechString
        Task { @MainActor in if self.speaking == done { self.speaking = nil } }
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) {
        let done = u.speechString
        Task { @MainActor in if self.speaking == done { self.speaking = nil } }
    }
}
