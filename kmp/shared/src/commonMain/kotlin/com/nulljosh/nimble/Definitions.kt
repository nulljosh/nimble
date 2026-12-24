package com.nulljosh.nimble

import io.ktor.http.encodeURLPathPart
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * "define X" from Wiktionary, then the Free Dictionary, so it never falls through to a Wikipedia search ("define nimble"
 * gave a game studio). Ported from `dictionary()` in docs/engine.js; keep the two in step. Offline-testable: every
 * request goes through [TextFetch].
 */
internal object Definitions {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val gate = Regex("""^(?:define|definition of|meaning of)\s+(.+)$""", RegexOption.IGNORE_CASE)
    private val htmlTag = Regex("<[^>]+>")

    @Serializable private data class WiktionaryReply(val en: List<WiktionaryEntry> = emptyList())
    @Serializable private data class WiktionaryEntry(val partOfSpeech: String = "", val definitions: List<Sense> = emptyList())
    @Serializable private data class FreeEntry(val meanings: List<FreeMeaning> = emptyList(), val sourceUrls: List<String> = emptyList())
    @Serializable private data class FreeMeaning(val partOfSpeech: String = "", val definitions: List<Sense> = emptyList())
    @Serializable private data class Sense(val definition: String? = null)

    /** The definition card, or null when the question is not "define X" or neither dictionary has the word. */
    suspend fun answer(input: String, get: TextFetch): Answer.Text? {
        val word = gate.find(input.trim())?.groupValues?.get(1) ?: return null
        val path = word.lowercase().encodeURLPathPart()
        get("https://en.wiktionary.org/api/rest_v1/page/definition/$path")?.let { wiktionary(word, it) }?.let { return it }
        return get("https://api.dictionaryapi.dev/api/v2/entries/en/$path")?.let { freeDictionary(word, it) }
    }

    // Wiktionary lists senses by history, not use ("nimble": "adept at taking or grasping" first), so the first two show.
    private fun wiktionary(word: String, body: String): Answer.Text? {
        val entry = runCatching { json.decodeFromString<WiktionaryReply>(body) }.getOrNull()?.en?.firstOrNull() ?: return null
        val senses = entry.definitions
            .map { it.definition.orEmpty().replace(htmlTag, "").trim().removeSuffix(".") }
            .filter { it.isNotEmpty() }.take(2)
        val first = senses.firstOrNull() ?: return null
        val text = senses.getOrNull(1)?.let { "$first; ${it.replaceFirstChar { c -> c.lowercase() }}." } ?: "$first."
        return Answer.Text(word, "(${entry.partOfSpeech.lowercase()}) $text", "Wiktionary", "https://en.wiktionary.org/wiki/${word.encodeURLPathPart()}")
    }

    private fun freeDictionary(word: String, body: String): Answer.Text? {
        val entry = runCatching { json.decodeFromString<List<FreeEntry>>(body) }.getOrNull()?.firstOrNull() ?: return null
        val meaning = entry.meanings.firstOrNull() ?: return null
        val text = meaning.definitions.firstOrNull()?.definition?.takeIf { it.isNotEmpty() } ?: return null
        return Answer.Text(word, "(${meaning.partOfSpeech}) $text", "Free Dictionary", entry.sourceUrls.firstOrNull())
    }
}
