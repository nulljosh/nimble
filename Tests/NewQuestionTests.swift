import XCTest
@testable import Nimble

@MainActor
final class NewQuestionTests: XCTestCase {
    func testNewQuestionClearsFieldAnswerAndRequestsFocus() {
        let state = AppState()
        state.queryText = "2+2"
        state.performQuery()
        XCTAssertNotEqual(state.result, .none)
        let focus = state.focusRequest

        state.newQuestion()

        XCTAssertEqual(state.queryText, "")
        XCTAssertEqual(state.result, .none)
        XCTAssertEqual(state.focusRequest, focus + 1)
    }

    /// A Tell me more still loading when the question changes used to leave the button stuck on "Thinking…" for good.
    func testANewQuestionDropsATellMoreOnItsWay() {
        let state = AppState()
        state.tellingMore = true
        state.queryText = "2+2"
        state.performQuery()
        XCTAssertFalse(state.tellingMore)

        state.tellingMore = true
        state.newQuestion()
        XCTAssertFalse(state.tellingMore)
    }

    /// Starting over on a spoken question must not read the next typed answer aloud.
    func testNewQuestionForgetsToSpeak() {
        let state = AppState()
        state.speakNextAnswer = true
        state.newQuestion()
        XCTAssertFalse(state.speakNextAnswer)
    }

    /// The AI question covers the answer on iPhone, so an answer that needs no AI must take it away, without choosing for you.
    func testAnOfflineAnswerPutsTheAIQuestionAway() {
        let state = AppState()
        state.aiConsent = nil
        state.askingAIConsent = true
        state.queryText = "2+2"
        state.performQuery()
        XCTAssertEqual(state.result, .math("4"))
        XCTAssertFalse(state.askingAIConsent)
        XCTAssertNil(state.aiConsent)
    }

    func testAnsweredQuestionIsSavedWithItsAnswer() {
        let state = AppState()
        state.queryText = "5 miles to km"
        state.performQuery()
        XCTAssertEqual(state.history.entries.first?.q, "5 miles to km")
        XCTAssertNotNil(state.history.entries.first?.a)
    }
}
