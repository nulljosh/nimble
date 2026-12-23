import XCTest
@testable import Nimble

/// The daily free AI answers, and who never gets a limit. Buying itself is tested on an iPhone in UITests/PaywallTests.
@MainActor
final class FreeAITests: XCTestCase {
    private var store: UserDefaults!

    override func setUp() async throws {
        store = UserDefaults(suiteName: "FreeAITests")
        store.removePersistentDomain(forName: "FreeAITests")
    }

    func testTheLimitIsReachedAfterTheLastFreeAnswerNotBefore() {
        for _ in 1..<FreeAI.perDay { FreeAI.countOne(in: store) }
        XCTAssertFalse(FreeAI.isSpent(in: store))
        FreeAI.countOne(in: store)
        XCTAssertTrue(FreeAI.isSpent(in: store))
    }

    func testANewDayStartsAgain() {
        let today = Date(timeIntervalSince1970: 1_766_000_000), tomorrow = today.addingTimeInterval(86_400)
        for _ in 0..<FreeAI.perDay { FreeAI.countOne(now: today, in: store) }
        XCTAssertTrue(FreeAI.isSpent(now: today, in: store))
        XCTAssertEqual(FreeAI.used(now: tomorrow, in: store), 0)
        FreeAI.countOne(now: tomorrow, in: store)
        XCTAssertEqual(FreeAI.used(now: tomorrow, in: store), 1)
    }

    /// The Mac reports the version someone first got, iPhone the build.
    func testPeopleWhoHadNimbleBeforeKeepEverything() {
        for old in ["1.0.0", "9.9.9", "10.2.1", "1", "20", "114", "115", "202609210918", "202610111645", "202610181545"] { XCTAssertTrue(ProPlan.app.hadItBefore(old), old) }
        for new in ["10.3.0", "10.10.0", "202612222130", "202701010000"] { XCTAssertFalse(ProPlan.app.hadItBefore(new), new) }
    }
}
