package com.nulljosh.nimble

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * The downloaded pack on this device. The app fetches it once by default; Settings removes it or fetches it again.
 * Null from [platformOfflinePackStore] on platforms without offline answers yet (the section is then hidden).
 */
interface OfflinePackStore {
    /** The installed pack, or null when none is downloaded. Read once, then kept in memory until [remove]. */
    suspend fun load(): OfflinePack?

    /** The server's list of packs and their sizes, or null when it cannot be reached. */
    suspend fun remoteIndex(): PackIndex?

    /** The chosen topic pack, or null for everything. One pack is kept at a time; [download] fetches this one. */
    var topic: String?

    /** The topic of the pack on this device, or null for everything. */
    fun installedTopic(): String?

    /**
     * Fetches, gunzips, checks and stores the pack. [onProgress] gets bytes so far and the total (or -1 when unknown).
     * Throws when the download or the pack is bad; nothing is stored then.
     */
    suspend fun download(onProgress: (Long, Long) -> Unit): OfflinePack

    /**
     * The download nobody tapped for: once, on an unmetered network, not in Private mode, and never after [remove].
     * Quiet when it fails; the next launch tries again.
     */
    suspend fun downloadByDefault()

    /** Deletes the stored pack, and keeps [downloadByDefault] from bringing it back. */
    suspend fun remove()
}

/** The pack's public address: the same file the web and Mac/iPhone apps read. */
const val OFFLINE_PACK_URL = "https://nimble.jaybulb.com/pack/wikipedia-top-v1.json.gz"
const val OFFLINE_PACK_INDEX_URL = "https://nimble.jaybulb.com/pack/index.json"

/** The topic packs the builder can write. index.json says which of them exist. */
val PACK_TOPICS = listOf("science", "history", "geography")

/** index.json: the full pack's size, and each topic pack's file and size. */
@Serializable
data class PackIndex(val bytes: Long? = null, val topics: Map<String, PackTopic> = emptyMap()) {
    /** The topics to offer: those listed, plus the chosen one. Empty when none is listed. */
    fun offered(chosen: String?): List<String> =
        if (PACK_TOPICS.none { it in topics }) emptyList() else PACK_TOPICS.filter { it in topics || it == chosen }

    fun bytesFor(topic: String?): Long? = topics[topic]?.bytes ?: bytes
}

@Serializable
data class PackTopic(val file: String, val bytes: Long? = null)

private val indexJson = Json { ignoreUnknownKeys = true }

fun parsePackIndex(text: String): PackIndex? = runCatching { indexJson.decodeFromString<PackIndex>(text) }.getOrNull()

/** True when the device has a network connection. Offline answers take over when it does not. */
expect fun networkAvailable(): Boolean

/** Private mode: nothing leaves the device. Kept across launches (SharedPreferences on Android, java.util.prefs on desktop). */
expect fun loadPrivateMode(): Boolean
expect fun savePrivateMode(on: Boolean)

/** The chosen theme's enum name, kept across launches the same way; null until the user picks one. */
expect fun loadThemeName(): String?
expect fun saveThemeName(name: String)

/** NFKD of the lowercased text, the same normalization as the Swift and web lookup (accents split off, then dropped). */
internal expect fun nfkdLowercase(s: String): String

/** The store for this platform, or null when it has none. */
expect fun platformOfflinePackStore(): OfflinePackStore?

/** "2026-10-12" to "Oct 12", read as a plain date so the day never shifts with the zone. */
fun packAsOfLabel(builtAt: String): String? {
    val months = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
    val parts = builtAt.split("-")
    if (parts.size != 3) return null
    val month = parts[1].toIntOrNull() ?: return null
    val day = parts[2].toIntOrNull() ?: return null
    if (month !in 1..12) return null
    return "${months[month - 1]} $day"
}

/** 1948983 to "1.9 MB". */
fun megabytes(bytes: Long): String {
    val tenths = (bytes * 10 + 524_288) / 1_048_576
    return "${tenths / 10}.${tenths % 10} MB"
}

/** 9000 to "9,000". */
fun thousands(n: Int): String {
    val digits = n.toString()
    return digits.reversed().chunked(3).joinToString(",").reversed()
}
