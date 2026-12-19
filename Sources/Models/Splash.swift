import Foundation

/// When the iPhone's opening animation plays. It is for someone opening the app to look at it: anyone already waiting on
/// an answer (Siri, the share sheet, the Action button) goes straight in, and so do Reduce Motion, screenshots and UI tests.
enum Splash {
    static let seconds = 3.0

    static func shouldShow(isQA: Bool, arguments: [String], reduceMotion: Bool, hasParkedQuestion: Bool) -> Bool {
        !isQA && !reduceMotion && !hasParkedQuestion && !arguments.contains { $0.hasPrefix("UITEST_") }
    }
}
