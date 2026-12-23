import XCTest
@testable import Nimble

@MainActor
final class SpeakerTests: XCTestCase {
    func testToggleStartsThenStopsTheSameText() {
        let s = Speaker()
        s.toggle("Paris is the capital of France.")
        XCTAssertEqual(s.speaking, "Paris is the capital of France.")
        s.toggle("Paris is the capital of France.")
        XCTAssertNil(s.speaking)
    }

    func testANewTextReplacesTheOldOne() {
        let s = Speaker()
        s.toggle("one")
        s.toggle("two")
        XCTAssertEqual(s.speaking, "two")
        s.stop()
        XCTAssertNil(s.speaking)
    }

    /// Samantha's voice is picked only when it is switched on, installed here, and the phone's language is English.
    func testSamanthaVoiceIsPickedWhenOnAndInstalled() {
        let s = Speaker()
        s.samanthaVoice = true
        let english = Locale.preferredLanguages.first?.hasPrefix("en") == true
        if Speaker.samanthaInstalled, english {
            XCTAssertEqual(s.voice()?.identifier, Speaker.samanthaIdentifier)
        }
    }
}

@MainActor
final class VoiceLoopTests: XCTestCase {
    func testASpokenQuestionsAnswerIsReadBackOnce() {
        let state = AppState()
        state.speakNextAnswer = true
        state.result = .loading
        XCTAssertTrue(state.speakNextAnswer, "loading is not the answer yet")
        state.result = .math("10", steps: [])
        XCTAssertEqual(Speaker.shared.speaking, "10")
        XCTAssertFalse(state.speakNextAnswer)
        Speaker.shared.stop()
        state.result = .math("20", steps: [])
        XCTAssertNil(Speaker.shared.speaking, "a typed question is not read aloud")
    }
}
