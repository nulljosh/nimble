import SwiftUI

extension ProPlan {
    static let app = ProPlan(
        name: "Nimble Pro", base: "com.nulljosh.nimble.ios.pro", firstVersion: "10.3.0", firstBuild: "202612222130",   // above every build sold before: some were dates (202610181545), so 116 locked those owners out
        symbol: "lightbulb.max.fill",
        points: [("AI answers with no daily limit", "infinity"), ("Tell me more, on every answer", "text.append")],
        alwaysFree: "Math, units, graphs, live cards, offline answers, Private mode and your own AI key stay free, and so do \(FreeAI.perDay) AI answers a day.",
        privacy: URL(string: "https://nimble.jaybulb.com/privacy.html")!)
}

/// The AI answers Nimble's own service gives free each day. They are the only part of the app that costs money to run,
/// so they are the only part with a limit. The count stays on this device and starts again at midnight.
enum FreeAI {
    static let perDay = 20
    private static let dayKey = "freeAI.day", countKey = "freeAI.count"

    static func used(now: Date = Date(), in store: UserDefaults = NimbleStorage.defaults()) -> Int {
        store.string(forKey: dayKey) == day(now) ? store.integer(forKey: countKey) : 0
    }

    static func countOne(now: Date = Date(), in store: UserDefaults = NimbleStorage.defaults()) {
        let n = used(now: now, in: store) + 1
        store.set(day(now), forKey: dayKey)
        store.set(n, forKey: countKey)
    }

    static func isSpent(now: Date = Date(), in store: UserDefaults = NimbleStorage.defaults()) -> Bool {
        used(now: now, in: store) >= perDay
    }

    private static func day(_ date: Date) -> String {
        let d = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return "\(d.year ?? 0)-\(d.month ?? 0)-\(d.day ?? 0)"
    }
}

/// Under an answer once the day's free AI answers are used: what happened, and the way past it.
struct FreeAISpentNote: View {
    #if os(macOS)
    @Environment(\.openWindow) private var openWindow
    #else
    @State private var showingPlans = false
    #endif

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("That was today's \(FreeAI.perDay) free AI answers. Everything else still works, and they start again tomorrow.")
                .font(.nimbleCaption)
                .foregroundStyle(Color.soft)
                .fixedSize(horizontal: false, vertical: true)
            #if os(macOS)
            // A window of its own: the HUD and the menu bar panel close when they lose focus, and a sheet would go with them.
            Button("Get \(ProPlan.app.name)") { openWindow(id: "pro"); NSApp.activate(ignoringOtherApps: true) }
                .accessibilityIdentifier("get-pro")
            #else
            Button("Get \(ProPlan.app.name)") { showingPlans = true }
                .font(.nimbleCalloutBold)
                .foregroundStyle(Color.text)
                .minimumTapTarget()
                .accessibilityIdentifier("get-pro")
                .sheet(isPresented: $showingPlans) { ProPlansView() }
            #endif
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
