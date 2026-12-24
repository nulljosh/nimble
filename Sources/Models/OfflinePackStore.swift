import Foundation
import Observation

/// Keeps the offline pack on this device. The app fetches it once on its own (`downloadByDefault()`), and Settings can
/// remove it or fetch it again.
/// The file lives in Application Support/Nimble (the QA root in a QA launch), decompressed, so it loads without gunzip.
@MainActor
@Observable
final class OfflinePackStore {
    enum Phase: Equatable {
        case absent
        case downloading(Double)
        case ready
        case failed
    }

    static let packURL = URL(string: "https://nimble.jaybulb.com/pack/wikipedia-top-v1.json.gz")!
    static let indexURL = URL(string: "https://nimble.jaybulb.com/pack/index.json")!
    static let fileName = "wikipedia-top-v1.json"
    /// The topic packs the builder can write. index.json says which of them exist.
    static let topicNames = ["science", "history", "geography"]

    /// index.json: the full pack's size, and each topic pack's file and size. `topics` can be missing.
    struct Index: Decodable {
        struct Topic: Decodable {
            let file: String
            let bytes: Int64?
        }
        let bytes: Int64?
        let topics: [String: Topic]?
    }

    private(set) var pack: OfflinePack?
    private(set) var phase: Phase = .absent
    /// The chosen topic pack, or nil for everything. One pack is kept at a time.
    private(set) var topic: String?
    private(set) var index: Index?

    private let directory: URL
    private let session: URLSession

    init(directory: URL = NimbleStorage.supportDirectory(), session: URLSession = .shared) {
        self.directory = directory
        self.session = session
        let saved = try? String(contentsOf: topicURL, encoding: .utf8)
        topic = saved.flatMap { $0.isEmpty ? nil : $0 }
    }

    /// The topics to offer: those index.json lists, plus the chosen one. Empty when it lists none.
    var topics: [String] {
        let listed = index?.topics ?? [:]
        guard Self.topicNames.contains(where: { listed[$0] != nil }) else { return [] }
        return Self.topicNames.filter { listed[$0] != nil || $0 == topic }
    }

    /// Size of the chosen .gz from index.json, for the Download label. Nil until the index loads.
    var downloadBytes: Int64? {
        if let topic, let listed = index?.topics?[topic] { return listed.bytes }
        return index?.bytes
    }

    var fileURL: URL { directory.appendingPathComponent(Self.fileName) }
    private var topicURL: URL { directory.appendingPathComponent("offline-pack-topic") }
    /// Left behind by `remove()`, so a pack the user deleted never comes back on its own.
    private var removedMarker: URL { directory.appendingPathComponent("offline-pack-removed") }

    /// Reads a pack already on disk. The decode runs off the main thread; await the returned task to use it at once.
    @discardableResult
    func load() -> Task<Void, Never>? {
        let url = fileURL
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return Task.detached(priority: .utility) {
            let loaded = (try? Data(contentsOf: url)).flatMap { try? JSONDecoder().decode(OfflinePack.File.self, from: $0) }
            await MainActor.run { [weak self] in
                guard let self, let loaded else { return }
                self.pack = OfflinePack(file: loaded)
                self.phase = .ready
            }
        }
    }

    /// Reads index.json: sizes and topics (a few hundred bytes; the pack itself waits for a tap).
    func loadIndex() async {
        guard index == nil else { return }
        if let (data, _) = try? await session.data(from: Self.indexURL),
           let loaded = try? JSONDecoder().decode(Index.self, from: data) {
            index = loaded
        }
    }

    /// Picks a topic (nil for everything). With no pack yet it is only remembered; otherwise the new pack is fetched
    /// and replaces the old one, which keeps answering if the download fails.
    func choose(_ name: String?) async {
        if case .downloading = phase { return }
        guard name != topic else { return }
        topic = name
        if phase == .absent {
            saveTopic()
        } else {
            await download()
        }
    }

    private func saveTopic() {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try? Data((topic ?? "").utf8).write(to: topicURL, options: .atomic)
    }

    /// The download nobody tapped for: only with no pack on disk and none removed before. A failure stays quiet, and the
    /// next launch tries again. The caller checks the network and Private mode.
    func downloadByDefault() async {
        let files = FileManager.default
        guard phase == .absent, !files.fileExists(atPath: fileURL.path), !files.fileExists(atPath: removedMarker.path) else { return }
        await download()
        if phase == .failed { phase = .absent }
    }

    /// Downloads, gunzips, checks and keeps the pack. A failure leaves any earlier state alone and shows .failed.
    func download() async {
        if case .downloading = phase { return }
        phase = .downloading(0)
        do {
            var url = Self.packURL
            if let name = topic {
                await loadIndex()
                guard let index else { throw URLError(.cannotLoadFromNetwork) }
                if let listed = index.topics?[name] {
                    url = Self.packURL.deletingLastPathComponent().appendingPathComponent(listed.file)
                } else {
                    topic = nil // no longer offered: fetch everything
                }
            }
            let gz = try await fetch(url) { [weak self] fraction in
                // A late progress tick must not put a finished or failed download back to downloading.
                Task { @MainActor in
                    guard let self, case .downloading = self.phase else { return }
                    self.phase = .downloading(fraction)
                }
            }
            try await install(gz: gz)
        } catch {
            phase = .failed
        }
    }

    /// Checks a downloaded .gz, writes the decompressed JSON, and makes it the live pack.
    func install(gz: Data) async throws {
        let dir = directory
        let file = fileURL
        let built: (Data, OfflinePack) = try await Task.detached(priority: .utility) {
            guard let json = OfflinePack.gunzip(gz) else { throw URLError(.cannotDecodeContentData) }
            let decoded = try JSONDecoder().decode(OfflinePack.File.self, from: json)
            guard !decoded.entries.isEmpty else { throw URLError(.cannotParseResponse) }
            return (json, OfflinePack(file: decoded))
        }.value
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try built.0.write(to: file, options: .atomic)
        try? FileManager.default.removeItem(at: removedMarker)
        saveTopic()
        pack = built.1
        phase = .ready
    }

    #if DEBUG
    /// QA only: installs a pack from a .gz right away, so a screenshot's first query never races the install.
    func installForQA(gz: Data) {
        guard let json = OfflinePack.gunzip(gz),
              let file = try? JSONDecoder().decode(OfflinePack.File.self, from: json) else { return }
        pack = OfflinePack(file: file)
        phase = .ready
    }
    #endif

    /// Removes the pack from this device. The next answer offline says it is not in the pack.
    func remove() {
        try? FileManager.default.removeItem(at: fileURL)
        try? Data().write(to: removedMarker)
        pack = nil
        phase = .absent
    }

    /// The offline answer for a question, when a pack is loaded.
    func answer(_ query: String) -> OfflinePack.Answer? {
        pack?.answer(query)
    }

    /// Downloads one URL with progress (0...1), using the task's own progress so the total is the server's length.
    private func fetch(_ url: URL, progress: @escaping @Sendable (Double) -> Void) async throws -> Data {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Data, Error>) in
            let holder = ObservationHolder()
            let task = session.downloadTask(with: url) { tmp, response, error in
                holder.observation = nil
                if let error { cont.resume(throwing: error); return }
                guard let tmp, (response as? HTTPURLResponse)?.statusCode == 200, let data = try? Data(contentsOf: tmp) else {
                    cont.resume(throwing: URLError(.badServerResponse))
                    return
                }
                cont.resume(returning: data)
            }
            holder.observation = task.progress.observe(\.fractionCompleted, options: [.new]) { p, _ in
                progress(p.fractionCompleted)
            }
            task.resume()
        }
    }
}

/// Holds the progress observation for one download, released when that download completes.
private final class ObservationHolder: @unchecked Sendable {
    var observation: NSKeyValueObservation?
}
