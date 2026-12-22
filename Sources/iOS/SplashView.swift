import SwiftUI
import UIKit

extension Splash {
    @MainActor static var showsOnThisLaunch: Bool {
        let stores = [NimbleStorage.defaults(), NimbleStorage.sharedDefaults()].compactMap { $0 }
        return shouldShow(isQA: QASandbox.launch, arguments: CommandLine.arguments,
                          reduceMotion: UIAccessibility.isReduceMotionEnabled,
                          hasParkedQuestion: stores.contains { !($0.string(forKey: AskNimbleIntent.pendingKey) ?? "").isEmpty || $0.bool(forKey: AskByVoiceIntent.pendingKey) })
    }
}

extension EnvironmentValues {
    /// True while the splash covers the app. The search field holds its keyboard back until then, and a widget link ends it.
    @Entry var splashIsShowing: Binding<Bool> = .constant(false)
}

/// The opening animation: the launch screen's lightbulb comes on, the name appears, and the app fades in. Three
/// seconds, once per cold launch, and a tap skips it. It starts as an exact copy of the system launch screen (same
/// image, same yellow), so nothing jumps. The app loads underneath, so the wait costs no loading time.
struct SplashView: View {
    let onEnd: () -> Void
    @State private var isLit = false
    @State private var showsName = false

    var body: some View {
        ZStack {
            Color("LaunchBackground").ignoresSafeArea()
            Circle()
                .fill(.white)
                .frame(width: 260, height: 260)
                .blur(radius: 60)
                .scaleEffect(isLit ? 1.15 : 0.4)
                .opacity(isLit ? 0.75 : 0)
            Image("LaunchIcon")
                .scaleEffect(isLit ? 1.06 : 1)
                .overlay(alignment: .bottom) {
                    Text(verbatim: "Nimble")
                        .font(.nimbleTitle)
                        .foregroundStyle(.black)
                        .fixedSize()
                        .dynamicTypeSize(...DynamicTypeSize.xxxLarge) // bigger would run into the bulb
                        .offset(y: showsName ? 56 : 44)
                        .opacity(showsName ? 1 : 0)
                }
        }
        .contentShape(Rectangle())
        .onTapGesture(perform: onEnd)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Nimble")
        .accessibilityAddTraits(.isButton)
        .task {
            withAnimation(.easeInOut(duration: 0.9).delay(0.2).repeatCount(3, autoreverses: true)) { isLit = true }
            withAnimation(.spring(duration: 0.6).delay(0.9)) { showsName = true }
            try? await Task.sleep(for: .seconds(Splash.seconds))
            onEnd()
        }
    }
}
