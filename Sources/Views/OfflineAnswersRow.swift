import SwiftUI

/// The "Offline answers" controls in Settings: progress while the pack downloads, remove when it is there, and a button to
/// get it back.
/// Shared by the iPhone Settings list and the Mac Settings panel.
struct OfflineAnswersRow: View {
    let store: OfflinePackStore
    /// The Mac panel is narrow and uses its small type; the iPhone list uses the body size.
    var compact = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(store.topic == nil
                 ? "The opening lines of 14,000 Wikipedia articles, so answers work with no network. Downloaded once, on Wi-Fi. Remove them any time."
                 : "The opening lines of Wikipedia articles on one topic, so answers work with no network. Remove them any time.")
                .font(compact ? .nimbleSmall : .nimbleSubhead)
                .foregroundStyle(Color.soft)
                .fixedSize(horizontal: false, vertical: true)

            if !store.topics.isEmpty {
                if case .downloading = store.phase {} else { topicPicker }
            }

            switch store.phase {
            case .absent, .failed:
                if store.phase == .failed {
                    Text("Could not download the offline pack. Try again on a connection.")
                        .font(compact ? .nimbleSmall : .nimbleSubhead)
                        .foregroundStyle(Color.soft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Button(downloadLabel) {
                    Task { await store.download() }
                }
                .font(compact ? .nimbleSmall : .nimbleSubheadMedium)
                .foregroundStyle(Color.text)
                .frame(minHeight: 44, alignment: .leading)
                .contentShape(Rectangle())
                .accessibilityHint("Downloads the offline Wikipedia pack")

                // A failed topic change leaves the earlier pack on the device.
                if store.pack != nil {
                    Button("Remove", role: .destructive) {
                        store.remove()
                    }
                    .font(compact ? .nimbleSmall : .nimbleSubheadMedium)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }

            case .downloading(let fraction):
                ProgressView(value: fraction)
                    .tint(Color.bulbDeep)
                Text("Downloading \(Int((fraction * 100).rounded())) percent")
                    .font(compact ? .nimbleSmall : .nimbleSubhead)
                    .foregroundStyle(Color.soft)
                    .monospacedDigit()
                    .frame(minHeight: 44, alignment: .leading)

            case .ready:
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(readyLabel)
                        .font(compact ? .nimbleSmall : .nimbleSubhead)
                        .foregroundStyle(Color.text)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 8)
                    Button("Remove", role: .destructive) {
                        store.remove()
                    }
                    .font(compact ? .nimbleSmall : .nimbleSubheadMedium)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
            }
        }
        .task { await store.loadIndex() }
    }

    /// Verbatim names: the catalog's "History" means past searches.
    private var topicPicker: some View {
        HStack(spacing: 8) {
            Text(verbatim: "Topic")
                .font(compact ? .nimbleSmall : .nimbleSubhead)
                .foregroundStyle(Color.text)
            Spacer(minLength: 8)
            Picker("Topic", selection: Binding(
                get: { store.topic ?? "" },
                set: { name in Task { await store.choose(name.isEmpty ? nil : name) } }
            )) {
                Text(verbatim: "Everything").tag("")
                ForEach(store.topics, id: \.self) { name in
                    Text(verbatim: name.capitalized).tag(name)
                }
            }
            .labelsHidden()
            .pickerStyle(.menu)
        }
        .frame(minHeight: 44)
    }

    private var downloadLabel: String {
        guard let bytes = store.downloadBytes else { return "Download offline answers" }
        return "Download offline answers (\(ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)))"
    }

    /// "Ready. 14,000 articles, as of Dec 4." The date is the pack's build date.
    private var readyLabel: String {
        let count = store.pack?.entries.count ?? 0
        let articles = "Ready. \(count.formatted()) articles"
        guard let built = store.pack?.builtAt, let asOf = OfflinePack.asOfLabel(built) else { return articles + "." }
        return "\(articles), as of \(asOf)."
    }
}
