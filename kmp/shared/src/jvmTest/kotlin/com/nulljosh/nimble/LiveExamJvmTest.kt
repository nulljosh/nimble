package com.nulljosh.nimble

import java.io.File
import kotlin.test.Test
import kotlin.test.assertTrue
import kotlinx.coroutines.delay

/**
 * The web's live exam (test/exam.js) on the Kotlin engine that Windows, Android and Linux share: the same questions, the
 * same patterns and the same bar, so any miss fails. It asks the real sources, so it runs only with NIMBLE_LIVE=1. The
 * score and every miss go to build/live-exam.txt.
 */
class LiveExamJvmTest {
    @Test
    fun liveExam() = runBlockingTest {
        if (System.getenv("NIMBLE_LIVE") == null) return@runBlockingTest
        // Each question is ["text",/regex/flags] in test/exam.js; JS and Java regexes agree on everything the exam uses.
        val q = Regex("""\["((?:[^"\\]|\\.)*)",/((?:[^/\\\n]|\\.)+)/([a-z]*)\]""").findAll(File("../../test/exam.js").readText()).map { m ->
            val opts = if ('i' in m.groupValues[3]) setOf(RegexOption.IGNORE_CASE) else emptySet()
            m.groupValues[1].replace("\\\"", "\"") to Regex(m.groupValues[2], opts)
        }.toList()
        assertTrue(q.size > 100, "read only ${q.size} questions from test/exam.js")
        val client = AnswerClient(privateMode = { false })
        val missed = mutableListOf<String>()
        for ((question, re) in q) {
            // The proxy allows 20 AI calls a minute per IP, so pace the exam like test/exam.js does.
            if (QueryEngine.evaluateMath(question) == null && Units.convert(question) == null) delay(3_200)
            // Each question stands alone, as in test/exam.js: no earlier answers go along, and the proxy's cache can answer.
            client.turns.clear()
            val a = client.query(question)
            val shown = when (a) {
                is Answer.Math -> a.value
                is Answer.Text -> listOfNotNull(a.heading, a.body).joinToString(" ")
                is Answer.CardAnswer -> "${a.card.big} ${a.card.unit} ${a.card.sub}"
                is Answer.Market -> listOfNotNull(a.title, a.big).joinToString(" ")
                else -> ""
            }
            if (!re.containsMatchIn(shown)) missed += "$question => ${a::class.simpleName}: ${shown.take(120)}"
        }
        val report = "${q.size - missed.size}/${q.size} pass live (Kotlin)\nmissed:\n" + missed.joinToString("\n")
        File("build/live-exam.txt").writeText(report)
        println(report)
        assertTrue(missed.isEmpty(), report)
    }
}
