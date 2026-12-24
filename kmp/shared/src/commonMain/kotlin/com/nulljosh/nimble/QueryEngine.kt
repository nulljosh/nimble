package com.nulljosh.nimble

/** Ported from Sources/Models/QueryEngine.swift -- keep the two in step. */
enum class QueryType { MATH, FACTUAL, DEFINITION, GENERIC }

object QueryEngine {

    private val mathWords = Regex(
        "\\b(square root|sqrt|sin|cos|tan|log|ln|absolute|power|exponent|factorial|percentage|modulo|mod)\\b"
    )
    private val operatorish = Regex("[+\\-*/^%]|times|divided|multiplied|plus|minus|squared|cubed")
    private val numberish = Regex(
        "\\d|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|" +
            "fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|" +
            "sixty|seventy|eighty|ninety|hundred|thousand|million"
    )
    private val askPrefix = Regex("^(ask|answer|question|about|to)\\b")
    private val questionWord = Regex("^(who|what|when|where|why|how)\\b")
    private val copula = Regex("\\b(is|was|are|were)\\s+(the\\s+)?")
    private val definitionPrefix = Regex("^(define|what is|what does|what's|whats|definition|meaning)")

    fun classify(input: String): QueryType {
        val q = input.lowercase().trim()
        if (isMath(q)) return QueryType.MATH
        if (questionWord.containsMatchIn(q) || copula.containsMatchIn(q)) return QueryType.FACTUAL
        if (definitionPrefix.containsMatchIn(q)) return QueryType.DEFINITION
        return QueryType.GENERIC
    }

    private fun isMath(q: String): Boolean {
        if (mathWords.containsMatchIn(q)) return true
        return operatorish.containsMatchIn(q) &&
            numberish.containsMatchIn(q) &&
            !askPrefix.containsMatchIn(q)
    }

    private val mathFunctionNames = listOf("sqrt", "sin", "cos", "tan", "log", "ln", "abs", "pow", "mod", "pi")
    private const val MATH_CHARS = "0123456789.+-*/^%() ,eE"

    /**
     * Returns the formatted answer, or null when the input is not arithmetic we can do
     * offline. Mirrors the Swift ordering: natural language first, then the prose guard,
     * then the evaluator.
     */
    /** "7 factorial", "7!", "255 in binary", "255 in hex": exact, offline, as text. Factorials stop at 20!, the largest
     *  that fits 64 bits. Mirrors numberFact() in docs/engine.js. */
    fun numberFact(input: String): String? {
        val q = input.trim().lowercase().removeSuffix("?")
        Regex("""^(?:what is )?(\d{1,2})\s*(?:!|factorial)$|^(?:what is )?(?:the )?factorial (?:of )?(\d{1,2})$""").find(q)?.let { m ->
            val n = (m.groupValues[1].ifEmpty { m.groupValues[2] }).toLong()
            if (n > 20) return null
            var out = 1L
            for (i in 2..n) out *= i
            return out.toString().reversed().chunked(3).joinToString(",").reversed()
        }
        Regex("""^(?:convert )?(\d{1,15}) (?:in|to|into) (binary|hex|hexadecimal|octal)$""").find(q)?.let { m ->
            val radix = when (m.groupValues[2]) { "binary" -> 2; "octal" -> 8; else -> 16 }
            return m.groupValues[1].toLong().toString(radix).uppercase()
        }
        return null
    }

    fun evaluateMath(input: String): String? {
        // "log10(1000)": log is already base 10, and the lexer reads letters only.
        val expr = input.trim().replace(Regex("(?i)\\blog10\\("), "log(")
        if (expr.isEmpty()) return null
        numberFact(expr)?.let { return it }

        parseNaturalLanguageMath(expr)?.let { nl ->
            Expr.eval(nl)?.let { return Expr.format(it) }
        }

        // Strip the function names, then anything left that is not a math character means
        // this is prose, not an expression.
        var probe = expr.lowercase()
        for (fn in mathFunctionNames) probe = probe.replace(fn, "")
        if (!probe.all { it in MATH_CHARS || it.isWhitespace() }) return null

        // A bare number is not a calculation.
        val hasOperation = expr.any { it in "+-*/^%" } ||
            mathFunctionNames.any { expr.lowercase().contains("$it(") } ||
            expr.lowercase() == "pi" || expr.lowercase() == "e"
        if (!hasOperation) return null

        // "3 log(10)" is 3 times log(10), as on the web.
        return Expr.eval(expr.replace(Regex("(\\d)\\s+(?=(?:sqrt|sin|cos|tan|log|ln|abs|pi)\\b)"), "$1*"))?.let { Expr.format(it) }
    }

    private val wordNumbers = mapOf(
        "zero" to "0", "one" to "1", "two" to "2", "three" to "3", "four" to "4",
        "five" to "5", "six" to "6", "seven" to "7", "eight" to "8", "nine" to "9",
        "ten" to "10", "eleven" to "11", "twelve" to "12", "thirteen" to "13",
        "fourteen" to "14", "fifteen" to "15", "sixteen" to "16", "seventeen" to "17",
        "eighteen" to "18", "nineteen" to "19", "twenty" to "20", "thirty" to "30",
        "forty" to "40", "fifty" to "50", "sixty" to "60", "seventy" to "70",
        "eighty" to "80", "ninety" to "90", "hundred" to "100", "thousand" to "1000",
        "million" to "1000000"
    )

    private val wordOperators = mapOf(
        "plus" to "+", "add" to "+", "added to" to "+",
        "minus" to "-", "subtract" to "-", "less" to "-",
        "times" to "*", "multiplied by" to "*",
        "divided by" to "/", "over" to "/",
        "to the power of" to "^", "squared" to "^2", "cubed" to "^3"
    )

    private val fillerPatterns = listOf(
        "what is ", "whats ", "what's ", "calculate ", "how much is ",
        "compute ", "solve ", "evaluate ", "the answer to ", "result of "
    )

    private val fractions = mapOf("half" to 2, "third" to 3, "quarter" to 4)

    /** "half of 250", "25% off 80", "15 percent tip on 60", "average of 2, 4 and 9". Mirrors docs/engine.js. */
    private fun everydayMath(s: String): String = s
        // "1,000" is one thousand; "2, 4 and 9" (comma then space) stays a list.
        .replace(Regex("(\\d),(\\d{3})\\b"), "\$1\$2")
        // "split 120 four ways", "double 36", "what percent is 20 of 80", "20 is what percent of 80", "increase 50 by 10%".
        .replace(Regex("^split ([\\d.]+) (\\w+) ways$")) { m -> "(${m.groupValues[1]}/${wordNumbers[m.groupValues[2]] ?: m.groupValues[2]})" }
        .replace(Regex("^(double|twice|triple) ([\\d.]+)$")) { "(${it.groupValues[2]}*${if (it.groupValues[1] == "triple") 3 else 2})" }
        .replace(Regex("^(?:what )?percent(?:age)? is ([\\d.]+) of ([\\d.]+)$"), "(\$1/\$2*100)")
        .replace(Regex("^([\\d.]+) is what percent(?:age)? of ([\\d.]+)$"), "(\$1/\$2*100)")
        .replace(Regex("^(increase|decrease|raise|reduce) ([\\d.]+) by ([\\d.]+) ?(?:%|percent)$")) {
            "(${it.groupValues[2]}*(1${if (it.groupValues[1] == "increase" || it.groupValues[1] == "raise") "+" else "-"}${it.groupValues[3]}/100))"
        }
        .replace(Regex("^an? (?=\\d)"), "")
        // "cube root of 27", "square root of 2": a power, so the plain-math check below still holds.
        .replace(Regex("^(?:the )?(cube|square) root of ([\\d.]+)$")) { "(${it.groupValues[2]}^(1/${if (it.groupValues[1] == "cube") 3 else 2}))" }
        .replace(Regex("\\b(?:a |one )?(half|third|quarter) of ([\\d.]+)")) { "(${it.groupValues[2]}/${fractions[it.groupValues[1]]})" }
        .replace(Regex("([\\d.]+)\\s*(?:%|percent)\\s*off\\s*([\\d.]+)"), "(\$2-\$2*\$1/100)")
        .replace(Regex("([\\d.]+)\\s*(?:%|percent)\\s*(?:tip\\s+)?(?:of|on)\\s*"), "\$1/100*")
        .replace(Regex("\\b(?:the )?(?:average|mean) of ([\\d.]+(?:\\s*(?:,\\s*and\\b|,|\\band\\b)\\s*[\\d.]+)+)")) {
            val n = it.groupValues[1].split(Regex("\\s*(?:,|\\band\\b)\\s*")).filter(String::isNotEmpty)
            "((${n.joinToString("+")})/${n.size})"
        }

    /** "whats nine plus ten" -> "9 + 10". Null when it is not word-math. */
    fun parseNaturalLanguageMath(input: String): String? {
        var text = input.lowercase().replace("’", "'").trim()

        for (filler in fillerPatterns) {
            if (text.startsWith(filler)) text = text.removePrefix(filler)
        }
        text = text.replace("?", "").trim()

        val everyday = everydayMath(text)
        if (everyday == text) {
            // "what is 9 times 3" has digits, not number words: either kind counts.
            if (!wordNumbers.keys.any { text.contains(it) } && text.none { it.isDigit() }) return null
            if (!wordOperators.keys.any { text.contains(it) } && !Regex("""\d\s*[+*/^%-]\s*[\d(]""").containsMatchIn(text)) return null
        }
        text = everyday

        // Longest first so "to the power of" wins over "over", and "multiplied by" over
        // "multiplied". Word-boundaried so "less" does not chew through "unless".
        for ((word, op) in wordOperators.entries.sortedByDescending { it.key.length }) {
            text = text.replace(Regex("\\b" + Regex.escape(word) + "\\b"), " $op ")
        }
        for ((word, num) in wordNumbers) {
            text = text.replace(Regex("\\b$word\\b"), num)
        }
        // "twenty one" is 21, "one hundred" is 100, "two thousand" is 2000 (as on the web).
        text = text.replace(Regex("\\b([2-9]0) ([1-9])\\b")) { (it.groupValues[1].toInt() + it.groupValues[2].toInt()).toString() }
            // The zeros are appended, not multiplied: toLong() throws on a number past 19 digits.
            .replace(Regex("\\b(\\d+) 1(00|000|000000)\\b"), "\$1\$2")

        text = text.replace(Regex("\\s+"), " ").trim()
        if (!text.all { it in "0123456789.+-*/^%() " }) return null
        return text
    }

    val defaultSuggestions = listOf(
        "(3 + 5) * 12",
        "1 mile to feet",
        "10 km to miles",
        "100 - 37",
        "1024 * 1024",
        "15% of 240",
        "180 C to F",
        "2 hours to seconds",
        "2^10",
        "255 in binary",
        "256 / 8",
        "3 cups to ml",
        "500 MB to GB",
        "7 factorial",
        "Atomic number of carbon"
    )

    fun randomSuggestion(): String = defaultSuggestions.random()

    /** The caption above a background answer. Same words as QueryResult.backgroundCaption in Swift. */
    const val BACKGROUND_CAPTION = "Not a direct answer to your question. Background from Wikipedia:"

    private val letterRun = Regex("\\p{L}+")
    private val questionWords = setOf("what", "who", "when", "where", "which", "how")
    private val questionFiller = questionWords + setOf(
        "was", "is", "are", "were", "the", "a", "an", "of", "in", "on", "to", "did", "does", "do", "it", "its", "that",
    )

    /**
     * A specific question ("what was the first color photograph of a rainbow") that only a generic topic page answers.
     * Same rule as isSpecificQuestion in docs/engine.js and Sources/Models/QueryEngine.swift.
     */
    fun isSpecificQuestion(question: String, topic: String): Boolean {
        val words = letterRun.findAll(question.lowercase()).map { it.value }.toList()
        val first = words.firstOrNull() ?: return false
        if (first !in questionWords) return false
        val topicWords = letterRun.findAll(topic.lowercase()).map { it.value }.toSet()
        return words.any { it !in questionFiller && it !in topicWords }
    }

    /** Marks a Wikipedia topic page that answers a specific question as background. Anything else passes through. */
    fun labelIfGeneric(answer: Answer.Text, question: String): Answer.Text {
        val topic = answer.heading ?: return answer
        if (answer.source != "Wikipedia" || !isSpecificQuestion(question, topic)) return answer
        return answer.copy(background = true)
    }

    /** The quiet lines under a text answer's header: one line only, the resting note first, then the background caption. */
    fun leadLines(background: Boolean, aiNote: String?): List<String> =
        if (background) listOf(listOfNotNull(aiNote, BACKGROUND_CAPTION).joinToString(" ")) else listOfNotNull(aiNote)

    /**
     * Reshapes a question into better search terms, matching the Swift preprocessQuery.
     * Returns the DuckDuckGo query and the Wikipedia query, which differ for "where is X".
     */
    fun preprocess(raw: String): Pair<String, String> {
        var q = raw.trim().trimEnd('?').trim()

        Regex("(?i)^who\\s+(?:is|was|are|were)\\s+(?:the\\s+)?(.+)$").find(q)?.let {
            val rest = it.groupValues[1].trim()
            if (rest.isNotEmpty()) return rest to rest
        }
        Regex("(?i)^what(?:'s|\\s+is|\\s+was)\\s+(?:the\\s+)?(.+)$").find(q)?.let {
            val rest = it.groupValues[1].trim()
            if (rest.isNotEmpty()) return rest to rest
        }
        Regex("(?i)^where\\s+is\\s+(.+?)(?:\\s+located)?$").find(q)?.let {
            val rest = it.groupValues[1].trim()
            if (rest.isNotEmpty()) return "$rest location" to rest
        }
        Regex("(?i)^how\\s+(much|many|tall|old|big|far|long|wide|deep|large|small|fast|heavy)\\s+is\\s+(.+)$")
            .find(q)?.let {
                val adj = it.groupValues[1].lowercase()
                val entity = it.groupValues[2].trim()
                if (entity.isNotEmpty()) return "$entity $adj" to entity
            }

        return raw to raw
    }
}
