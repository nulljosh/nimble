import SwiftUI

struct SearchView: View {
    @Environment(AppState.self) private var state
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.splashIsShowing) private var splashIsShowing
    @FocusState private var isInputFocused: Bool
    @AppStorage("whats_new_seen_version", store: NimbleStorage.defaults()) private var whatsNewSeenVersion = ""
    @State private var tries: [String] = []
    @State private var confirmingClear = false
    /// A widget link can arrive with History or Settings in front; this brings the Ask tab back.
    var onOpenLink: () -> Void = {}

    var body: some View {
        @Bindable var state = state

        NavigationStack {
            VStack(spacing: 0) {
                ScrollView {
                    VStack(spacing: 0) {
                        // No heading: the field's placeholder cycles through example questions until you type.
                        Color.clear.frame(height: 28)

                        searchField

                        Group {
                            if state.askingAIConsent {
                                ConsentCard()
                            } else if state.result != .none {
                                ResultView()
                            } else {
                                recent
                            }
                        }
                        .padding(.top, 24)
                        .animation(reduceMotion ? nil : .spring(duration: 0.3), value: state.result == .loading)

                        Text("Math, units and graphs work offline. Everything else gets one sentence and a source.")
                            .font(.nimbleSmall)
                            .foregroundStyle(Color.dim)
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 28)
                    }
                    .padding(.horizontal, 18)
                    .padding(.bottom, 24)
                }
                .scrollDismissesKeyboard(.interactively)
            }
            .onAppear {
                // Screenshots: `-shot "5 miles to km"` launches straight onto an answer.
                // A shot launch leaves the field unfocused, so no keyboard or "slide to type" overlay lands in the frame.
                if let q = UserDefaults.standard.string(forKey: "shot") {
                    // `-shotDisagree YES` (with -shotStub) also answers the consent prompt, so the shot shows the answer.
                    if UserDefaults.standard.bool(forKey: "shotDisagree") { state.aiConsent = true }
                    state.queryText = q; state.performQuery(); return
                }
                focusOnOpen()
            }
            .onChange(of: splashIsShowing.wrappedValue) { _, showing in if !showing { focusOnOpen() } }
            // The consent card's Allow button sat behind the keyboard; drop it while the card shows.
            .onChange(of: state.askingAIConsent) { _, asking in if asking { isInputFocused = false } }
            // New question puts the caret back in the field.
            .onChange(of: state.focusRequest) { _, _ in isInputFocused = true }
            // Untitled bar, painted cream: it carries only the New question pencil, top right, once there is an answer.
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Color.bg, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbar {
                if state.result != .none {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button(action: { state.newQuestion() }) {
                            Image(systemName: "square.and.pencil")
                                .font(.nimbleCallout)
                                .foregroundStyle(Color.dim)
                        }
                        .minimumTapTarget()
                        .accessibilityLabel("New question")
                    }
                }
            }
            // Light/dark follows the system, like the web app; the theme is only the accent.
            // Painted here, on the content: the NavigationStack's own system background
            // sits above a background set on the stack and turned the cream white.
            .background(Color.bg.ignoresSafeArea())
        }
        .preferredColorScheme(state.theme.colorScheme)
        // nimble://ask from the widget: land with the caret in the field.
        .onOpenURL { url in
            guard url.scheme == "nimble" else { return }
            splashIsShowing.wrappedValue = false
            onOpenLink()
            // nimble://ask?q= (question of the day) asks it straight away; a bare link focuses the field.
            if let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "q" })?.value, !q.isEmpty {
                state.queryText = String(q.prefix(300))
                state.performQuery()
                return
            }
            Task { try? await Task.sleep(for: .milliseconds(300)); isInputFocused = true }
        }
        .tint(state.theme.ink)  // caret and toolbar in the theme accent, not system blue
    }

    private func focusOnOpen() {
        // A first launch opens on the consent card; the keyboard would cover it and its buttons.
        guard !splashIsShowing.wrappedValue, whatsNewSeenVersion == whatsNewVersion, !state.askingAIConsent, state.result == .none else { return }
        isInputFocused = true
    }

    /// Like the web app: Ask on an empty field asks the example question it shows. Not while the mic is on, when it shows "Listening".
    private func ask() {
        if state.queryText.isEmpty, !state.voice.listening { state.queryText = state.currentPlaceholder }
        state.performQuery()
    }

    /// The web app's field: rounded, soft fill, hairline that turns into a yellow ring when focused, Ask at the end.
    private var searchField: some View {
        @Bindable var state = state
        let placeholder = state.voice.listening ? String(localized: "Listening") : state.currentPlaceholder

        // At accessibility sizes glyph, field, mic and Ask no longer fit one row: the field takes the top, the buttons sit below it.
        let stacked = dynamicTypeSize.isAccessibilitySize
        let layout = stacked ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))

        return layout {
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass")
                    .font(.nimbleLeadMedium)
                    .foregroundStyle(Color.bulbDeep)
                    .accessibilityHidden(true)

                TextField("", text: $state.queryText, prompt: Text(placeholder).foregroundStyle(Color.dim))
                    .textFieldStyle(.plain)
                    .font(.nimbleLead)
                    .foregroundStyle(Color.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .focused($isInputFocused)
                    .onSubmit { ask() }
                    .submitLabel(.search)

                if !state.queryText.isEmpty {
                    Button(action: { state.newQuestion() }) {
                        Image(systemName: "xmark.circle.fill")
                            .font(.nimbleLeadMedium)
                            .foregroundStyle(Color.dim)
                    }
                    .buttonStyle(.plain)
                    .minimumTapTarget()
                    .accessibilityLabel("Clear question")
                }
            }

            HStack(spacing: 10) {
                MicButton().environment(state)

                Button("Ask") { ask() }
                    .font(.nimbleCalloutBold)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .foregroundStyle(.black)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .glass(in: Capsule(), tint: .bulb)
                    .minimumTapTarget()
                    .buttonStyle(.plain)
                    .accessibilityLabel("Ask")
            }
            .frame(maxWidth: stacked ? .infinity : nil, alignment: .trailing)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .glass(in: fieldShape(stacked: stacked))
        .overlay {
            // The glass has its own edge; only focus draws a ring.
            if isInputFocused { fieldShape(stacked: stacked).stroke(Color.bulbDeep, lineWidth: 2) }
        }
    }

    /// A capsule on one line; a rounded block when the field stacks its buttons below.
    private func fieldShape(stacked: Bool) -> AnyShape { stacked ? AnyShape(RoundedRectangle(cornerRadius: 24)) : AnyShape(Capsule()) }

    /// Starter questions until there is history, then the last eight searches.
    @ViewBuilder
    private var recent: some View {
        if state.history.entries.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                // The lightbulb is decorative here, so VoiceOver skips him.
                Image("Nim")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 96, height: 96)
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 16)
                    .accessibilityHidden(true)
                RecentList(title: "TRY", items: tries)
            }
            .onAppear {
                if tries.isEmpty { tries = Array(Set((0..<12).map { _ in state.randomSuggestion() })).prefix(4).map { $0 } }
            }
        } else {
            RecentList(title: "RECENT", items: state.history.entries.prefix(8).map(\.q), onClear: { confirmingClear = true }, isHistory: true)
                // Clear wipes every question, on the Mac too through iCloud, so it asks first.
                .confirmationDialog("History", isPresented: $confirmingClear, titleVisibility: .visible) {
                    Button("Clear", role: .destructive) { state.clearHistory() }
                }
        }
    }
}
