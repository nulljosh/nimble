package com.nulljosh.nimble

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

/** The Offline answers section's state: what is on the device, or what the download is doing. */
private sealed class PackUi {
    data object Checking : PackUi()
    data object NotInstalled : PackUi()
    data class Downloading(val sent: Long, val total: Long) : PackUi()
    data class Ready(val count: Int, val builtAt: String) : PackUi()
    /** [installed]: an earlier pack is still on the device. */
    data class Failed(val installed: Boolean) : PackUi()
}

@Composable
private fun TopicRow(label: String, selected: Boolean, theme: NimbleTheme, onClick: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().selectable(selected = selected, role = Role.RadioButton, onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = null, modifier = Modifier.padding(vertical = 12.dp))
        Spacer(Modifier.width(8.dp))
        Text(label, color = theme.text, fontSize = 16.sp)
    }
}

@Composable
/** Settings. [store] is null where there is no offline pack store yet (desktop), and the offline section is left out. */
fun SettingsScreen(store: OfflinePackStore?, theme: NimbleTheme, onTheme: (NimbleTheme) -> Unit, onBack: () -> Unit, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    var ui by remember { mutableStateOf<PackUi>(PackUi.Checking) }
    var privateOn by remember { mutableStateOf(loadPrivateMode()) }

    var index by remember { mutableStateOf<PackIndex?>(null) }
    var topic by remember { mutableStateOf(store?.topic) }

    LaunchedEffect(store) {
        if (store != null) {
            val pack = store.load()
            if (pack != null) store.topic = store.installedTopic()
            topic = store.topic
            ui = pack?.let { PackUi.Ready(it.count, it.builtAt) } ?: PackUi.NotInstalled
            index = store.remoteIndex()
        }
    }

    fun download() {
        store ?: return
        ui = PackUi.Downloading(0, -1)
        scope.launch {
            ui = try {
                val pack = store.download { sent, total -> ui = PackUi.Downloading(sent, total) }
                PackUi.Ready(pack.count, pack.builtAt)
            } catch (e: Exception) {
                PackUi.Failed(store.load() != null)
            }
            topic = store.topic
        }
    }

    /** With no pack yet the choice is only remembered; otherwise the new pack replaces the old one. */
    fun choose(name: String?) {
        if (store == null || name == topic) return
        store.topic = name
        topic = name
        if (ui != PackUi.NotInstalled) download()
    }

    fun remove() {
        store ?: return
        scope.launch {
            store.remove()
            ui = PackUi.NotInstalled
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(theme.background)
            .safeDrawingPadding()
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(tr("Settings"), color = theme.text, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        }
        ToolButton(tr("Back"), theme, onBack)

        Text(tr("Theme"), color = theme.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        ThemeSwatches(selected = theme, onSelect = onTheme)

        Text(tr("Private mode"), color = theme.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        Text(
            tr("When on, no question leaves this device. Math and the offline answers still work."),
            color = theme.muted,
            fontSize = 15.sp,
        )
        ToolButton(if (privateOn) tr("Private mode: on") else tr("Private mode: off"), theme) {
            privateOn = !privateOn
            savePrivateMode(privateOn)
        }

        if (store != null) {
        Text(tr("Offline answers"), color = theme.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        Text(
            if (topic == null) tr("The opening lines of 14,000 Wikipedia articles, so answers work with no network. Downloaded once, on Wi-Fi. Remove them any time.")
            else tr("The opening lines of Wikipedia articles on one topic, so answers work with no network. Remove them any time."),
            color = theme.muted,
            fontSize = 15.sp,
        )

        val topics = index?.offered(topic).orEmpty()
        if (topics.isNotEmpty() && ui != PackUi.Checking && ui !is PackUi.Downloading) {
            Column {
                TopicRow(tr("Everything"), topic == null, theme) { choose(null) }
                topics.forEach { name ->
                    val label = when (name) {
                        "science" -> tr("Science")
                        "history" -> tr("World history")
                        else -> tr("Geography")
                    }
                    TopicRow(label, topic == name, theme) { choose(name) }
                }
            }
        }

        when (val s = ui) {
            PackUi.Checking -> Unit
            PackUi.NotInstalled -> {
                val bytes = index?.bytesFor(topic)
                ToolButton(
                    if (bytes != null) tr("Download ({s})", "s" to megabytes(bytes)) else tr("Download"),
                    theme,
                ) { download() }
            }
            is PackUi.Downloading -> {
                if (s.total > 0) {
                    LinearProgressIndicator(
                        progress = { (s.sent.toFloat() / s.total).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth(),
                        color = theme.accent,
                    )
                    Text(
                        tr("Downloading. {a} of {b}", "a" to megabytes(s.sent), "b" to megabytes(s.total)),
                        color = theme.muted,
                        fontSize = 15.sp,
                    )
                } else {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth(), color = theme.accent)
                    Text(tr("Downloading."), color = theme.muted, fontSize = 15.sp)
                }
            }
            is PackUi.Ready -> {
                Text(
                    tr("Ready. {a} articles, as of {b}.", "a" to thousands(s.count), "b" to (packAsOfLabel(s.builtAt) ?: s.builtAt)),
                    color = theme.text,
                    fontSize = 16.sp,
                )
                Spacer(Modifier.height(4.dp))
                ToolButton(tr("Remove"), theme) { remove() }
            }
            is PackUi.Failed -> {
                Text(
                    tr("Download failed. Check the connection and try again."),
                    color = theme.muted,
                    fontSize = 15.sp,
                )
                ToolButton(tr("Download"), theme) { download() }
                if (s.installed) ToolButton(tr("Remove"), theme) { remove() }
            }
        }
    }
    }
}
