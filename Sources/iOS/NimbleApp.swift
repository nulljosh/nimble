import SwiftUI

@main
struct NimbleApp: App {
    @State private var appState = AppState()
    @State private var showsSplash = Splash.showsOnThisLaunch

    init() {
        #if DEBUG
        // QA only: `-shotStub YES` answers the free Worker with the quota-out reply (Sources/iOS/QAWorkerStub.swift).
        if UserDefaults.standard.bool(forKey: "shotStub") { QAWorkerStub.install() }
        #endif
        WatchSolver.shared.start()
    }

    var body: some Scene {
        WindowGroup {
            RootTabView()
                .environment(\.splashIsShowing, $showsSplash)
                .environment(appState)
                // The What's New sheet would slide up over the splash, so it waits its turn.
                .overlay { if !showsSplash { WhatsNewSheet() } }
                .overlay {
                    if showsSplash {
                        SplashView { withAnimation(.easeOut(duration: 0.35)) { showsSplash = false } }
                            .transition(.opacity)
                    }
                }
        }
    }
}
