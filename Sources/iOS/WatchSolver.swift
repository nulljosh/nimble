import WatchConnectivity

/// Solves for the Apple Watch, which has no JavaScriptCore to run docs/engine.js: the watch sends a question
/// (Watch/PhoneSolver.swift), this iPhone runs `precalc` and sends the answer back. Nothing goes to a server.
final class WatchSolver: NSObject, WCSessionDelegate, Sendable {
    static let shared = WatchSolver()

    /// Called at launch, including when a watch question starts the app in the background.
    func start() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        // An empty reply means "not mine", so the watch moves on without waiting.
        guard let text = message["question"] as? String, let answer = QueryEngine.precalc(text)?.copyText else {
            replyHandler([:])
            return
        }
        replyHandler(["answer": answer])
    }

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}
    func sessionDidBecomeInactive(_ session: WCSession) {}
    /// The person switched to another watch: connect to that one.
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}
