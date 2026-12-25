package com.nulljosh.nimble

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** "define X", offline: every request is answered by a stub TextFetch. */
class DefinitionsTest {
    private val wiktionary = """{"en":[{"partOfSpeech":"Adjective","language":"English","definitions":[
        {"definition":"<a href=\"/wiki/adept\">Adept</a> at taking or grasping."},{"definition":""},{"definition":"Quick and light in movement or action."}]}]}"""
    private val free = """[{"word":"nimble","meanings":[{"partOfSpeech":"adjective","definitions":[{"definition":"Quick and light in movement or action."}]}],"sourceUrls":["https://en.wiktionary.org/wiki/nimble"]}]"""

    @Test
    fun defineGivesTheFirstTwoWiktionarySenses() = runBlockingTest {
        val a = Definitions.answer("define Nimble") { url ->
            wiktionary.takeIf { url == "https://en.wiktionary.org/api/rest_v1/page/definition/nimble" }
        }
        assertEquals("Nimble", a?.heading)
        assertEquals("(adjective) Adept at taking or grasping; quick and light in movement or action.", a?.body)
        assertEquals("Wiktionary", a?.source)
        assertEquals("https://en.wiktionary.org/wiki/Nimble", a?.sourceUrl)
    }

    @Test
    fun aWiktionaryMissAsksTheFreeDictionary() = runBlockingTest {
        val a = Definitions.answer("meaning of nimble") { url -> free.takeIf { url.startsWith("https://api.dictionaryapi.dev/") } }
        assertEquals("(adjective) Quick and light in movement or action.", a?.body)
        assertEquals("Free Dictionary", a?.source)
    }

    @Test
    fun noDefinitionOrABadBodyIsNull() = runBlockingTest {
        assertNull(Definitions.answer("define nimble") { null })
        assertNull(Definitions.answer("define nimble") { "<html>" })
    }

    @Test
    fun otherQuestionsAskNoDictionary() = runBlockingTest {
        var asked = 0
        assertNull(Definitions.answer("who wrote hamlet") { asked++; null })
        assertEquals(0, asked)
    }
}
