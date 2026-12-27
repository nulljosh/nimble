import Foundation
import CoreGraphics
#if canImport(JavaScriptCore)
import JavaScriptCore
#endif

// Wolfram-shaped queries the LLM answers badly: unit conversion and graphing.
// Both run before the answer engine, fully offline.
extension QueryEngine {

    /// Everything that answers with no network: units, math, graphs, the device's time zones, constants and who made
    /// Nimble. AppState asks this first; the offline exam (Tests/OfflineExamTests.swift) runs the same chain.
    func localAnswer(_ text: String, math: Bool = true) -> QueryResult? {
        if let converted = convert(text) { return converted }
        if math, let value = evaluateMath(text) { return .math(value, steps: mathSteps(text) ?? []) }
        if let pc = Self.precalc(text) { return pc }
        if let expr = graphExpression(text), let graph = sampleGraph(expr) { return graph }
        return Self.deviceTime(text) ?? constantAnswer(text) ?? identityAnswer(text)
    }

    // MARK: - Pre-Calculus

    /// Pre-Calculus answers from `precalc()` in docs/engine.js, run in JavaScriptCore so the web and the apps share
    /// one solver (log bases, series, quadratics, trig equations, identities). engine.js is bundled as a resource.
    /// Its `tryMath` covers what the Swift calculator does not ("3 log(10)"). watchOS has no JavaScriptCore: it asks the
    /// paired iPhone first (Watch/PhoneSolver.swift), and alone it answers only the text courses (TextCourses.swift).
    static func precalc(_ text: String) -> QueryResult? {
        #if canImport(JavaScriptCore)
        return PrecalcJS.shared.answer(text)
        #else
        return TextCourses.shared?.answer(text).map {
            .text(heading: nil, body: $0, source: "Nimble math", sourceURL: nil, imageURL: nil)
        }
        #endif
    }

    /// A country's capital from `capitalAnswer()` in docs/engine.js. Asked only with no network, after the offline pack:
    /// online the answer has a photo and a source. Nil on watchOS, like `precalc`.
    static func capitalAnswer(_ text: String) -> QueryResult? {
        #if canImport(JavaScriptCore)
        return PrecalcJS.shared.capital(text)
        #else
        return nil
        #endif
    }

    // MARK: - Units

    /// ponytail: flat table in base units (m, kg, L, m/s, B, s); add rows, not code.
    static let units: [String: (factor: Double, dim: String)] = [
        "mm": (0.001, "len"), "millimeter": (0.001, "len"), "millimeters": (0.001, "len"),
        "cm": (0.01, "len"), "centimeter": (0.01, "len"), "centimeters": (0.01, "len"),
        "m": (1, "len"), "meter": (1, "len"), "meters": (1, "len"), "metre": (1, "len"), "metres": (1, "len"),
        "km": (1000, "len"), "kilometer": (1000, "len"), "kilometers": (1000, "len"), "kilometre": (1000, "len"), "kilometres": (1000, "len"),
        "in": (0.0254, "len"), "inch": (0.0254, "len"), "inches": (0.0254, "len"),
        "ft": (0.3048, "len"), "foot": (0.3048, "len"), "feet": (0.3048, "len"),
        "yd": (0.9144, "len"), "yard": (0.9144, "len"), "yards": (0.9144, "len"),
        "mi": (1609.344, "len"), "mile": (1609.344, "len"), "miles": (1609.344, "len"),
        "g": (0.001, "mass"), "gram": (0.001, "mass"), "grams": (0.001, "mass"),
        "kg": (1, "mass"), "kilogram": (1, "mass"), "kilograms": (1, "mass"),
        "oz": (0.028349523125, "mass"), "ounce": (0.028349523125, "mass"), "ounces": (0.028349523125, "mass"),
        "lb": (0.45359237, "mass"), "lbs": (0.45359237, "mass"), "pound": (0.45359237, "mass"), "pounds": (0.45359237, "mass"),
        "ml": (0.001, "vol"), "milliliter": (0.001, "vol"), "milliliters": (0.001, "vol"),
        "l": (1, "vol"), "liter": (1, "vol"), "liters": (1, "vol"), "litre": (1, "vol"), "litres": (1, "vol"),
        "cup": (0.2365882365, "vol"), "cups": (0.2365882365, "vol"),
        "gal": (3.785411784, "vol"), "gallon": (3.785411784, "vol"), "gallons": (3.785411784, "vol"),
        "mph": (0.44704, "speed"), "kph": (0.277778, "speed"), "kmh": (0.277778, "speed"), "km/h": (0.277778, "speed"),
        "kb": (1e3, "data"), "mb": (1e6, "data"), "gb": (1e9, "data"), "tb": (1e12, "data"),
        "kilobytes": (1e3, "data"), "megabytes": (1e6, "data"), "gigabytes": (1e9, "data"), "terabytes": (1e12, "data"),
        "sec": (1, "time"), "second": (1, "time"), "seconds": (1, "time"),
        "min": (60, "time"), "minute": (60, "time"), "minutes": (60, "time"),
        "hr": (3600, "time"), "hour": (3600, "time"), "hours": (3600, "time"),
        "day": (86400, "time"), "days": (86400, "time"), "week": (604800, "time"), "weeks": (604800, "time"),
        "c": (0, "temp"), "celsius": (0, "temp"), "f": (0, "temp"), "fahrenheit": (0, "temp"), "k": (0, "temp"), "kelvin": (0, "temp"),
    ]

    /// "convert 100 f to c", "5 miles in km", "how many feet in 3 meters".
    func convert(_ input: String) -> QueryResult? {
        let q = input.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let patterns = [
            "^(?:convert\\s+)?(-?\\d+(?:\\.\\d+)?)\\s*°?\\s*([a-z/]+)\\s+(?:to|in|into|as)\\s+°?([a-z/]+)\\??$",
            "^how many\\s+([a-z/]+)\\s+(?:are\\s+)?in\\s+(-?\\d+(?:\\.\\d+)?)\\s*°?\\s*([a-z/]+)\\??$",
        ]
        for (i, p) in patterns.enumerated() {
            guard let m = q.range(of: p, options: .regularExpression) else { continue }
            let ns = q as NSString
            guard let re = try? NSRegularExpression(pattern: p),
                  let match = re.firstMatch(in: q, range: NSRange(m, in: q)) else { continue }
            let g = (1...3).map { ns.substring(with: match.range(at: $0)) }
            let (value, from, to) = i == 0 ? (g[0], g[1], g[2]) : (g[1], g[2], g[0])
            guard let v = Double(value), let out = Self.convertValue(v, from: from, to: to) else { return nil }
            // "180 c to f" reads back as °C and °F, not the letters that were typed.
            let deg = ["c": "°C", "f": "°F", "k": "K"]
            let temp = Self.units[from]?.dim == "temp"
            return .convert(from: Self.trim(v), to: Self.trim(out),
                            fromUnit: temp ? deg[String(from.prefix(1))] ?? from : from,
                            toUnit: temp ? deg[String(to.prefix(1))] ?? to : to)
        }
        return nil
    }

    static func convertValue(_ v: Double, from: String, to: String) -> Double? {
        guard let a = units[from], let b = units[to], a.dim == b.dim else { return nil }
        if a.dim == "temp" {
            let kelvin: Double
            switch from.first { case "c": kelvin = v + 273.15; case "f": kelvin = (v - 32) * 5 / 9 + 273.15; default: kelvin = v }
            switch to.first { case "c": return kelvin - 273.15; case "f": return (kelvin - 273.15) * 9 / 5 + 32; default: return kelvin }
        }
        return v * a.factor / b.factor
    }

    static func trim(_ v: Double) -> String {
        let s = String(format: "%.6f", v)
        return s.replacingOccurrences(of: "0+$", with: "", options: .regularExpression)
            .replacingOccurrences(of: "\\.$", with: "", options: .regularExpression)
    }

    // MARK: - Graph

    /// "y = x^2", "plot sin(x)", "graph 2x+1" -> the bare expression, or nil.
    func graphExpression(_ input: String) -> String? {
        var q = input.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let hadVerb = q.range(of: "^(plot|graph|draw|sketch)\\s+", options: .regularExpression) != nil
        q = q.replacingOccurrences(of: "^(plot|graph|draw|sketch)\\s+", with: "", options: .regularExpression)
        let hadY = q.range(of: "^(y|f\\(x\\))\\s*=\\s*", options: .regularExpression) != nil
        q = q.replacingOccurrences(of: "^(y|f\\(x\\))\\s*=\\s*", with: "", options: .regularExpression)
        guard hadVerb || hadY, q.contains("x"),
              q.range(of: "^[0-9a-z+\\-*/^(). ]+$", options: .regularExpression) != nil else { return nil }
        return q
    }

    /// Samples y over x in [-10, 10] with the same parser as the calculator. No network.
    func sampleGraph(_ expr: String) -> QueryResult? {
        let pts = Self.samplePoints(expr)
        guard pts.count > 2 else { return nil }
        return .graph(expr: expr, points: pts)
    }

    /// y at one x: substitute x, then make implicit multiplication explicit: 2(x), (x)(x), 3sin(x).
    static func value(of expr: String, at x: Double) -> Double? {
        // Fixed digits: "\(1e-07)" would put an e in the expression, and the parser reads e as Euler's number.
        let s = expr.replacingOccurrences(of: "x", with: "(" + String(format: "%.12f", x) + ")", options: .regularExpression)
            .replacingOccurrences(of: "(?<=[0-9)])\\s*(?=[a-z(])", with: "*", options: .regularExpression)
        return evaluateExpression(s)
    }

    /// 201 samples across [x0, x1]; the graph view resamples with it as you pan and zoom.
    static func samplePoints(_ expr: String, from x0: Double = -10, to x1: Double = 10) -> [CGPoint] {
        (0...200).compactMap { i -> CGPoint? in
            let x = x0 + (x1 - x0) * Double(i) / 200
            guard let y = value(of: expr, at: x) else { return nil }
            return CGPoint(x: x, y: y)
        }
    }
}

#if canImport(JavaScriptCore)
/// One JSContext with engine.js loaded, behind a lock: a JSContext is not safe to share across threads.
final class PrecalcJS: @unchecked Sendable {
    static let shared = PrecalcJS()
    private let lock = NSLock()
    private let context: JSContext?

    private init() {
        guard let url = Bundle.main.url(forResource: "engine", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8), let ctx = JSContext() else { context = nil; return }
        // engine.js reads saved settings at load; nothing here is saved, so every read is empty.
        ctx.evaluateScript("var localStorage = {getItem(){return null}, setItem(){}, removeItem(){}};")
        ctx.evaluateScript(source)
        // The text courses (socials, citizenship, driving) live in their own file so the web can load them late.
        if let courses = Bundle.main.url(forResource: "courses", withExtension: "js"),
           let text = try? String(contentsOf: courses, encoding: .utf8) { ctx.evaluateScript(text) }
        context = ctx
    }

    func capital(_ text: String) -> QueryResult? {
        lock.lock(); defer { lock.unlock() }
        guard let hit = context?.objectForKeyedSubscript("capitalAnswer")?.call(withArguments: [text]), hit.isObject,
              let body = hit.objectForKeyedSubscript("body")?.toString() else { return nil }
        return .text(heading: nil, body: body, source: "Nimble", sourceURL: nil, imageURL: nil)
    }

    func answer(_ text: String) -> QueryResult? {
        lock.lock(); defer { lock.unlock() }
        guard let ctx = context else { return nil }
        if let pc = ctx.objectForKeyedSubscript("precalc")?.call(withArguments: [text]), pc.isObject,
           let body = pc.objectForKeyedSubscript("body")?.toString(), !body.isEmpty, body != "undefined" {
            // An equation or derivative with working to show answers as math, so "Show steps" opens under it.
            if let w = ctx.objectForKeyedSubscript("workSteps")?.call(withArguments: [text]), w.isArray,
               let steps = w.toArray() as? [String], !steps.isEmpty {
                return .math(body, steps: steps)
            }
            return .text(heading: nil, body: body, source: "Nimble math", sourceURL: nil, imageURL: nil)
        }
        if let pc = ctx.objectForKeyedSubscript("precalc")?.call(withArguments: [text]), pc.isObject,
           let v = pc.objectForKeyedSubscript("value"), v.isNumber {
            return .math(QueryEngine.trim(v.toDouble()), steps: [])
        }
        if let v = ctx.objectForKeyedSubscript("tryMath")?.call(withArguments: [text]), v.isNumber {
            return .math(QueryEngine.trim(v.toDouble()), steps: [])
        }
        return nil
    }
}
#endif
