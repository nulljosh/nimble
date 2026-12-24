package com.nulljosh.nimble

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import io.ktor.client.HttpClient
import io.ktor.client.plugins.onDownload
import io.ktor.client.plugins.timeout
import io.ktor.client.request.get
import io.ktor.client.request.prepareGet
import io.ktor.client.statement.bodyAsText
import io.ktor.client.statement.readRawBytes
import java.io.File
import java.text.Normalizer
import java.util.zip.GZIPInputStream
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** The application context, set once by MainActivity. Used for the connection check and the pack's files. */
object AndroidAppContext {
    var context: Context? = null
}

actual fun networkAvailable(): Boolean {
    val ctx = AndroidAppContext.context ?: return true
    val cm = ctx.getSystemService(ConnectivityManager::class.java) ?: return true
    val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
}

/** Wi-Fi or Ethernet with no data limit. Unknown counts as metered. */
private fun onUnmeteredNetwork(): Boolean {
    val cm = AndroidAppContext.context?.getSystemService(ConnectivityManager::class.java) ?: return false
    return networkAvailable() && !cm.isActiveNetworkMetered
}

private fun prefs() = AndroidAppContext.context?.getSharedPreferences("nimble", Context.MODE_PRIVATE)

actual fun loadPrivateMode(): Boolean = prefs()?.getBoolean("private_mode", false) ?: false

actual fun savePrivateMode(on: Boolean) {
    prefs()?.edit()?.putBoolean("private_mode", on)?.apply()
}

actual fun loadThemeName(): String? = prefs()?.getString("theme", null)

actual fun saveThemeName(name: String) {
    prefs()?.edit()?.putString("theme", name)?.apply()
}

internal actual fun nfkdLowercase(s: String): String =
    Normalizer.normalize(s.lowercase(), Normalizer.Form.NFKD)

actual fun platformOfflinePackStore(): OfflinePackStore? =
    AndroidAppContext.context?.let { AndroidOfflinePackStore(it, AnswerClient.defaultClient()) }

/**
 * Keeps the decompressed pack as a JSON file in the app's private files directory. The gzip file is only read through
 * GZIPInputStream on download; nothing is written until the whole pack has parsed.
 */
class AndroidOfflinePackStore(context: Context, private val http: HttpClient) : OfflinePackStore {
    private val dir = File(context.applicationContext.filesDir, "offline-pack")
    private val file = File(dir, "wikipedia-top-v1.json")
    /** Left by [remove], so a pack the user deleted never comes back on its own. */
    private val removed = File(dir, "removed")
    /** The installed pack's topic, or with no pack yet the chosen one. Empty means everything. */
    private val topicFile = File(dir, "topic")
    private val downloading = Mutex()
    @Volatile private var cached: OfflinePack? = null

    @Volatile override var topic: String? = installedTopic()
        set(value) {
            field = value
            if (!file.exists()) { dir.mkdirs(); topicFile.writeText(value ?: "") }
        }

    override fun installedTopic(): String? = if (topicFile.exists()) topicFile.readText().ifEmpty { null } else null

    override suspend fun load(): OfflinePack? {
        cached?.let { return it }
        if (!file.exists()) return null
        val pack = withContext(Dispatchers.Default) { runCatching { OfflinePack.parse(file.readText()) }.getOrNull() }
        cached = pack
        return pack
    }

    override suspend fun remoteIndex(): PackIndex? = try {
        parsePackIndex(http.get(OFFLINE_PACK_INDEX_URL).bodyAsText())
    } catch (e: Exception) {
        null
    }

    override suspend fun downloadByDefault() {
        if (file.exists() || removed.exists() || loadPrivateMode() || !onUnmeteredNetwork()) return
        try {
            download { _, _ -> }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // Nobody asked for this one, so nobody hears about it.
        }
    }

    /** One download at a time: a tap during the default download waits for it and gets the same pack. */
    override suspend fun download(onProgress: (Long, Long) -> Unit): OfflinePack =
        downloading.withLock {
            val want = topic
            load()?.takeIf { installedTopic() == want } ?: fetch(want, onProgress)
        }

    private suspend fun fetch(want: String?, onProgress: (Long, Long) -> Unit): OfflinePack {
        var name = want
        var url = OFFLINE_PACK_URL
        if (want != null) {
            val index = remoteIndex() ?: error("The pack list could not be read.")
            val listed = index.topics[want]
            // No longer offered: fetch everything.
            if (listed == null) name = null else url = OFFLINE_PACK_URL.substringBeforeLast('/') + "/" + listed.file
        }
        // A 3 MB body on a slow connection can outrun the client's 8 s default, so this one request gets 2 minutes.
        val gz: ByteArray = http.prepareGet(url) {
            timeout { requestTimeoutMillis = 120_000 }
            onDownload { sent, total -> onProgress(sent, total ?: -1L) }
        }.execute { it.readRawBytes() }
        return withContext(Dispatchers.Default) {
            val text = GZIPInputStream(gz.inputStream()).bufferedReader().use { it.readText() }
            val pack = OfflinePack.parse(text) ?: error("The offline pack did not parse.")
            dir.mkdirs()
            val tmp = File(dir, "wikipedia-top-v1.tmp")
            tmp.writeText(text)
            if (!tmp.renameTo(file)) { tmp.copyTo(file, overwrite = true); tmp.delete() }
            removed.delete()
            topicFile.writeText(name ?: "")
            if (topic == want) topic = name
            cached = pack
            pack
        }
    }

    override suspend fun remove() {
        cached = null
        withContext(Dispatchers.Default) { file.delete(); dir.mkdirs(); removed.createNewFile() }
    }
}

actual fun systemLanguage(): String = java.util.Locale.getDefault().language
