import WatchConnectivity

/// The solver in docs/engine.js, run on the paired iPhone (Sources/iOS/WatchSolver.swift), because watchOS has no
/// JavaScriptCore. Works with no internet, as long as the iPhone is in range.
final class PhoneSolver: NSObject, WCSessionDelegate, Sendable {
    static let shared = PhoneSolver()

    func start() {
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /// The iPhone's answer, or nil when the question is not one for the solver, the iPhone is out of range, or it takes
    /// longer than five seconds.
    func solve(_ text: String) async -> String? {
        let session = WCSession.default
        guard session.activationState == .activated, session.isReachable else { return nil }
        // The reply, the error and the timeout race; the first one ends the stream and the rest do nothing.
        let (replies, reply) = AsyncStream.makeStream(of: String.self)
        session.sendMessage(["question": text], replyHandler: { message in
            if let answer = message["answer"] as? String { reply.yield(answer) }
            reply.finish()
        }, errorHandler: { _ in reply.finish() })
        let timeout = Task {
            try? await Task.sleep(for: .seconds(5))
            reply.finish()
        }
        defer { timeout.cancel() }
        return await replies.first { _ in true }
    }

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}
}
