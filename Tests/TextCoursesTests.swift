import XCTest
@testable import Nimble

/// The watch's own reader of docs/courses.js gives the answers the shared JavaScript solver gives.
final class TextCoursesTests: XCTestCase {
    func testAnswersMatchTheSharedSolver() throws {
        let courses = try XCTUnwrap(TextCourses.shared, "a table in docs/courses.js did not read")
        for (question, start) in [
            ("What is Question Period?", "The daily 45-minute session"),
            ("What is the Mercator projection?", "A cylindrical map projection"),
            ("What was the Truman Doctrine?", "President Truman's 1947 promise"),
            ("define mens rea", "The \"guilty mind\""),
            ("What is scarcity?", "The basic economic problem"),
            ("When was the potlatch banned?", "1884"),
            ("Who was Laura Secord?", "A pioneer wife and mother"),
            ("What is the capital of Nova Scotia?", "Halifax."),
            ("How do I use a roundabout?", "Slow down, yield to traffic"),
        ] {
            let answer = try XCTUnwrap(courses.answer(question), question)
            XCTAssertTrue(answer.hasPrefix(start), "\(question) => \(answer)")
            XCTAssertEqual(answer, QueryEngine.precalc(question)?.copyText, question)
        }
    }

    func testOtherQuestionsAreLeftAlone() throws {
        let courses = try XCTUnwrap(TextCourses.shared)
        XCTAssertNil(courses.answer("best pizza near me"))
        XCTAssertNil(courses.answer("solve x^2 = 9"))
        XCTAssertNil(courses.answer(""))
    }

    func testAnUnreadableTableIsRefused() {
        XCTAssertNil(TextCourses(source: "const SS_FACTS = [\n  [oops],\n];"))
    }
}
