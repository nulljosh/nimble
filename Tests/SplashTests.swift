import XCTest
@testable import Nimble

/// The splash is for someone opening the app to look at it. Anyone waiting on an answer goes straight in.
final class SplashTests: XCTestCase {
    private func shows(isQA: Bool = false, arguments: [String] = ["/Nimble"], reduceMotion: Bool = false, hasParkedQuestion: Bool = false) -> Bool {
        Splash.shouldShow(isQA: isQA, arguments: arguments, reduceMotion: reduceMotion, hasParkedQuestion: hasParkedQuestion)
    }

    func testShowsOnAnOrdinaryLaunch() { XCTAssertTrue(shows()) }
    func testSkipsWhenAQuestionIsWaiting() { XCTAssertFalse(shows(hasParkedQuestion: true)) }
    func testSkipsWithReduceMotion() { XCTAssertFalse(shows(reduceMotion: true)) }
    func testSkipsForScreenshotsAndUITests() {
        XCTAssertFalse(shows(isQA: true))
        XCTAssertFalse(shows(arguments: ["/Nimble", "UITEST_PAYWALL"]))
    }
    func testRunsThreeSeconds() { XCTAssertEqual(Splash.seconds, 3) }
}
