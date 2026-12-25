import SwiftUI

/// One screen: the text field (dictation is one tap away on the watch), the answer under it. Permission for the AI
/// service is asked once, on first launch, with the same words as the iPhone's consent card, never mid-question.
struct WatchAsk: View {
    /// 0 = not asked yet, 1 = allowed, 2 = declined. Math, units and weather never need it.
    @AppStorage("aiConsent") private var consent = 0
    @State private var question = ""
    @State private var answer: String?
    @State private var loading = false
    @State private var holding: String?
    /// The credit under an answer from the offline pack (CC BY-SA asks for it). Nil for every other answer.
    @State private var credit: String?
    /// The same offline Wikipedia pack as the iPhone. Read from disk only when the network has no answer, to save memory.
    @State private var offlinePack = OfflinePackStore()
    private let engine = QueryEngine()

    private let recipient = "Nimble's answer service (open models from OpenAI, Alibaba and Google, run on Groq and Cloudflare)"
    private let ink = Color(red: 1.0, green: 0.79, blue: 0.19)  // brand yellow, as AppState.theme

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                if consent == 0 {
                    consentCard(for: holding)
                } else {
                    TextField("Ask Nimble", text: $question)
                        .submitLabel(.search)
                        .onSubmit { ask(question) }
                    if loading { ProgressView().frame(maxWidth: .infinity) }
                    if let answer {
                        Text(answer)
                            .font(.body)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityLabel("Answer: \(answer)")
                        if let credit { Text(credit).font(.footnote).foregroundStyle(.secondary) }
                        // Listen: the watch's own voice reads the answer; a second tap stops it.
                        let listening = Speaker.shared.speaking == answer
                        Button(listening ? String(localized: "Stop") : String(localized: "Listen")) { Speaker.shared.toggle(answer) }
                            .accessibilityLabel(listening ? "Stop reading" : "Read the answer aloud")
                    }
                }
            }
            .padding(.horizontal, 4)
        }
        .navigationTitle("Nimble")
        // Fetched once without a tap, as on iPhone, and never over cellular or in Low Data Mode. A failure waits for the
        // next launch. No NWPathMonitor here: watchOS does not report a path to ordinary apps, so the session refuses.
        .task {
            guard !QASandbox.launch else { return }
            let config = URLSessionConfiguration.default
            config.allowsExpensiveNetworkAccess = false
            config.allowsConstrainedNetworkAccess = false
            await OfflinePackStore(session: URLSession(configuration: config)).downloadByDefault()
        }
        // QA hook, like the other apps: `-shot "question"` asks it on launch so a screenshot can show an answer.
        .onAppear {
            let args = ProcessInfo.processInfo.arguments
            if let i = args.firstIndex(of: "-shot"), i + 1 < args.count {
                question = args[i + 1]
                ask(question)
            }
        }
    }

    private func consentCard(for held: String?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Use AI to answer?").font(.headline)
            Text("Nimble sends your question text, and nothing else, to \(recipient). No account or personal data, and no record is kept.")
                .font(.footnote)
            Button("Allow") { consent = 1; holding = nil; if let held { ask(held) } }
                .tint(ink)
            Button("Don't Allow") { consent = 2; holding = nil; if let held { ask(held) } }
        }
    }

    private func ask(_ raw: String) {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        Speaker.shared.stop()  // a new question stops the last answer's reading
        answer = nil
        credit = nil
        // Units and plain math are instant here. Anything else goes to the iPhone's solver first, the same place in the
        // order as `precalc` in localAnswer; with no iPhone in range the watch carries on alone.
        if engine.convert(text) != nil || engine.evaluateMath(text) != nil {
            answerHere(text)
            return
        }
        loading = true
        Task {
            let solved = await PhoneSolver.shared.solve(text)
            loading = false
            if let solved { answer = solved } else { answerHere(text) }
        }
    }

    private func answerHere(_ text: String) {
        // Same first step as AppState.performQuery on iPhone and Mac: units, math, graphs, time zones and constants,
        // all offline and instant. The offline exam runs this same chain.
        if let local = engine.localAnswer(text) {
            answer = local.copyText ?? String(localized: "No answer")
            return
        }
        // Weather, currency and local time are plain lookups with no AI, so they never need permission.
        let card = engine.isCardQuery(text)
        // Only a question that would reach the AI needs permission.
        if !card, consent == 0, engine.siteHost(text) == nil {
            holding = text
            return
        }
        loading = true
        Task {
            var result = card ? await engine.card(text) : nil
            if result == nil { result = await engine.query(text, useLLM: consent == 1) }
            // Nothing from the network (offline, most often): the offline pack answers, when it is on the watch.
            if case .error? = result, let hit = await packAnswer(text) {
                answer = hit.text
                let asOf = OfflinePack.asOfLabel(hit.builtAt).map { " · as of \($0)" } ?? ""
                credit = "Offline pack · Wikipedia (CC BY-SA)" + asOf
            } else {
                answer = result?.copyText ?? String(localized: "No answer")
            }
            loading = false
        }
    }

    private func packAnswer(_ text: String) async -> OfflinePack.Answer? {
        if offlinePack.pack == nil { await offlinePack.load()?.value }
        return offlinePack.answer(text)
    }
}
