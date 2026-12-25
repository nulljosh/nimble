package com.nulljosh.nimble

/** The two-letter language the device is set to: "en", "fr", "es", "zh", "pa", and so on. */
expect fun systemLanguage(): String

/**
 * The English text, in the device's language when the catalog has it, else English as written. [args] fill the
 * named slots: `tr("Open {s}", "s" to name)`. The table is generated (scripts/i18n-gen.mjs), so a new string goes
 * into i18n/kotlin.json with every translation, its Arabic and Hebrew into i18n/rtl.json, and the generator is rerun.
 */
fun tr(en: String, vararg args: Pair<String, String>): String {
    val lang = uiLanguage()
    var s = I18N_TABLE[en]?.get(lang) ?: I18N_RTL_TABLE[en]?.get(lang) ?: en
    for ((k, v) in args) s = s.replace("{$k}", v)
    return s
}

/** Android and older Java still call Hebrew "iw". */
private fun uiLanguage(): String = systemLanguage().let { if (it == "iw") "he" else it }

/** True when the app shows in Arabic or Hebrew, so the screens mirror. */
fun isRightToLeft(): Boolean = uiLanguage() in setOf("ar", "he")
