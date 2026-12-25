import Foundation

/// The question and answer tables of docs/courses.js, read as data. watchOS has no JavaScriptCore, so this is how the
/// watch answers the text courses (socials, geography, history, law, economics, First Peoples, citizenship, driving)
/// with no iPhone in range. The tables stay in courses.js; only the matching (termAsk in engine.js) is ported. The
/// geography and economics sums in courses.js are code, not tables, so they still need the iPhone.
struct TextCourses: Sendable {
    static let shared = Bundle.main.url(forResource: "courses", withExtension: "js")
        .flatMap { try? String(contentsOf: $0, encoding: .utf8) }
        .flatMap(TextCourses.init(source:))

    private struct Row: Sendable {
        let pattern: NSRegularExpression
        let body: String
    }

    private struct Course: Sendable {
        let facts: [Row]                // phrase questions, matched anywhere
        let terms: [Row]                // "what is X", matched whole
        let trims: [NSRegularExpression] // words dropped before the terms are tried
        let capitals: Bool              // the citizenship test answers capitals first
    }

    private let courses: [Course]
    private let capitals: [String: String]

    private static let who = "^(?:who|what) (?:was|were|is|are) "
    /// Table prefix in courses.js and the words its function drops, in the order precalc tries them.
    private static let tables: [(name: String, trims: [String])] = [
        ("SS", [" in canada$"]),
        ("GEO", [" in (?:physical )?geography$"]),
        ("HIST", [who, " in (?:history|world history)$"]),
        ("LAW", [" in (?:canadian |canada'?s? |bc |criminal |civil |contract |tort |family )?law$| in canada$"]),
        ("ECON", [" in economics$"]),
        ("FP", [who, " in (?:bc|british columbia|canada)$"]),
        ("CIT", [who, " in canada$"]),
        ("DRV", []),
    ]

    /// TERM_ASKS in engine.js.
    private static let asks = [
        "^(?:what (?:is|are) )?(?:the )?(?:main )?(?:functions?|roles?|jobs?|purposes?) of (?:the |a |an )?(.+)$",
        "^what (?:does|do) (?:the |a |an )?(.+?) (?:do|carry|transport|make|produce|release|secrete|store|control|contain)$",
        "^how (?:are|is|do|does) (?:the |a |an )?(.+?) (?:formed|form|made|created|forms)$",
        "^what happens (?:at|in|during) (?:the |a |an )?(.+)$",
        "^what causes (?:the |a |an )?(.+)$",
        "^(?:what (?:is|are) )?(?:the |a |an )?(.+?) made (?:up )?of$",
        "^(?:what (?:is|are|was|were) |define )?(?:the |a |an )?(.+)$",
    ].map { try! NSRegularExpression(pattern: $0) }

    private static let capital = try! NSRegularExpression(
        pattern: "^(?:what is )?(?:the )?capital (?:city )?of (?:the province of |the territory of )?([a-z. ]+?)(?: province| territory)?$")

    /// Nil when any table is missing or any row does not read, so a change to courses.js fails the tests, not a question.
    init?(source: String) {
        func rows(_ name: String, whole: Bool) -> [Row]? {
            guard var json = Self.between("const \(name) = [", "\n];", in: source) else { return nil }
            if json.hasSuffix(",") { json.removeLast() }
            guard let pairs = try? JSONDecoder().decode([[String]].self, from: Data("[\(json)]".utf8)) else { return nil }
            var out: [Row] = []
            for pair in pairs {
                guard pair.count == 2,
                      let re = try? NSRegularExpression(pattern: whole ? "^(?:\(pair[0]))$" : pair[0]) else { return nil }
                out.append(Row(pattern: re, body: pair[1]))
            }
            return out
        }
        var courses: [Course] = []
        for table in Self.tables {
            // The driving test has facts only.
            guard let facts = rows(table.name + "_FACTS", whole: false),
                  let terms = table.name == "DRV" ? [Row]() : rows(table.name + "_TERMS", whole: true) else { return nil }
            courses.append(Course(facts: facts, terms: terms, trims: table.trims.map { try! NSRegularExpression(pattern: $0) },
                                  capitals: table.name == "CIT"))
        }
        guard let json = Self.between("const CIT_CAPITALS = {", "};", in: source),
              let capitals = try? JSONDecoder().decode([String: String].self, from: Data("{\(json)}".utf8)) else { return nil }
        self.courses = courses
        self.capitals = capitals
    }

    /// The answer precalc gives in engine.js for a question in these tables, or nil.
    func answer(_ text: String) -> String? {
        // The same clean-up as the first line of precalc.
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            .replacingOccurrences(of: "[?.!]+$", with: "", options: .regularExpression)
            .replacingOccurrences(of: "[−–]", with: "-", options: .regularExpression)
            .replacingOccurrences(of: "^(?:what(?:'s|’s| is) |find |calculate |determine )(?:the )?", with: "", options: .regularExpression)
        for course in courses {
            if course.capitals, let place = Self.group(Self.capital, q), let city = capitals[place] { return city + "." }
            if let fact = course.facts.first(where: { Self.matches($0.pattern, q) }) { return fact.body }
            let asked = course.trims.reduce(q) { s, re in
                re.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: "")
            }
            for ask in Self.asks {
                guard let term = Self.group(ask, asked)?
                    .replacingOccurrences(of: " (?:in|of) (?:the )?(?:body|cell|human body)$", with: "", options: .regularExpression) else { continue }
                if let hit = course.terms.first(where: { Self.matches($0.pattern, term) }) { return hit.body }
            }
        }
        return nil
    }

    private static func between(_ start: String, _ end: String, in source: String) -> String? {
        guard let from = source.range(of: start),
              let to = source.range(of: end, range: from.upperBound..<source.endIndex) else { return nil }
        return String(source[from.upperBound..<to.lowerBound])
    }

    private static func matches(_ re: NSRegularExpression, _ s: String) -> Bool {
        re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil
    }

    private static func group(_ re: NSRegularExpression, _ s: String) -> String? {
        re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)).flatMap { Range($0.range(at: 1), in: s) }.map { String(s[$0]) }
    }
}
