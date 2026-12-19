import AppKit
import Carbon.HIToolbox

/// Registers a system-wide chord to summon Nimble.
///
/// Carbon's `RegisterEventHotKey` is the only global-hotkey API that needs neither an
/// Accessibility permission prompt (`NSEvent.addGlobalMonitorForEvents` does) nor a
/// third-party package. SwiftUI's `.keyboardShortcut` only fires when Nimble is already
/// frontmost, which is useless for summoning it.
///
/// ponytail: the chord is hardcoded to ⌥Space. Make it configurable in Preferences only
/// if it needs to be, every other Nimble setting predates a reason to.
@MainActor
enum GlobalHotkey {
    private static var ref: EventHotKeyRef?
    private static var onTap: (() -> Void)?
    private static var onHold: (() -> Void)?
    private static var onRelease: (() -> Void)?
    /// Runs while the chord is down and not yet long enough to count as a hold.
    private static var pending: Task<Void, Never>?
    private static var holding = false
    private static let holdDelay: Double = 0.4

    /// A quick press is `tap`; keeping the chord down is `hold`, and letting go after that is `release`.
    static func register(tap: @escaping @MainActor () -> Void,
                         hold: @escaping @MainActor () -> Void,
                         release: @escaping @MainActor () -> Void) {
        guard ref == nil else { return }
        onTap = tap
        onHold = hold
        onRelease = release

        var specs = [kEventHotKeyPressed, kEventHotKeyReleased].map {
            EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32($0))
        }
        // The C callback cannot capture, so the actions live in statics.
        // Carbon delivers hot-key events on the main run loop, so the isolation
        // assumption below holds; the callback is nonisolated only because it is C.
        InstallEventHandler(GetApplicationEventTarget(), { _, event, _ in
            let down = GetEventKind(event) == UInt32(kEventHotKeyPressed)
            MainActor.assumeIsolated { down ? GlobalHotkey.pressed() : GlobalHotkey.released() }
            return noErr
        }, ItemCount(specs.count), &specs, nil, nil)

        let id = EventHotKeyID(signature: OSType(0x4E4D424C), id: 1) // 'NMBL'
        RegisterEventHotKey(UInt32(kVK_Space), UInt32(optionKey), id,
                            GetApplicationEventTarget(), 0, &ref)
    }

    private static func pressed() {
        pending = Task {
            try? await Task.sleep(for: .seconds(holdDelay))
            guard !Task.isCancelled else { return }
            pending = nil
            holding = true
            onHold?()
        }
    }

    private static func released() {
        if holding {
            holding = false
            onRelease?()
        } else if let waiting = pending {
            waiting.cancel()
            pending = nil
            onTap?()
        }
    }

    /// One chord, both directions: summon it, or dismiss it if it is already frontmost.
    static func toggleNimble(open: () -> Void) {
        if NSApp.isActive {
            NSApp.hide(nil)
        } else {
            open()
            NSApp.activate(ignoringOtherApps: true)
        }
    }
}
