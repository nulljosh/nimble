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

    /// The Mac shows the AI question above the answer, so the last answer used to look like the new question's.
    func testTheAIQuestionTakesTheLastAnswerAway() {
        let state = AppState()
        state.aiConsent = nil
        state.queryText = "2+2"
        state.performQuery()
        XCTAssertEqual(state.result, .math("4"))
        state.queryText = "who founded the city of winnipeg"
        state.performQuery()
        XCTAssertNotEqual(state.result, .math("4"))
        if state.askingAIConsent { XCTAssertEqual(state.result, .none) } // not asked when the test Mac is offline
    }

    /// "AT&T" used to search for "AT", and "C++" for "C".
    func testSearchLinkKeepsAndAndPlus() {
        let state = AppState()
        state.privateMode = true // no request leaves the test
        state.queryText = "AT&T or C++"
        state.performQuery()
        XCTAssertEqual(state.searchURL, "https://duckduckgo.com/?q=AT%26T%20or%20C%2B%2B")
    }

    func testAnsweredQuestionIsSavedWithItsAnswer() {
        let state = AppState()
        state.queryText = "5 miles to km"
        state.performQuery()
        XCTAssertEqual(state.history.entries.first?.q, "5 miles to km")
        XCTAssertNotNil(state.history.entries.first?.a)
    }
}
