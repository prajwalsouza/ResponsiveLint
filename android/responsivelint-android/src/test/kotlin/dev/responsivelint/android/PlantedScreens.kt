package dev.responsivelint.android

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.height
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable
fun FixtureTheme(render: Render, content: @Composable () -> Unit) =
    MaterialTheme(colorScheme = if (render.theme == Theme.Dark) darkColorScheme() else lightColorScheme()) {
        Surface(Modifier.fillMaxSize()) { content() }
    }

/** Three planted bugs, each a common Compose mistake. */
@Composable
fun PlantedScreen() = Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
    // 1. Overlap: a badge aligned to the top end of a Box sits on the title once the title reaches it.
    Box(Modifier.fillMaxWidth().testTag("card")) {
        Text("Weekly planning review and goals", Modifier.testTag("title"), style = MaterialTheme.typography.titleLarge)
        Text("NEW", Modifier.align(Alignment.TopEnd).background(MaterialTheme.colorScheme.primaryContainer).padding(horizontal = 6.dp).testTag("badge"))
    }
    // 2. Squashed: buttons of fixed width leave the description a sliver at narrow widths and large fonts.
    Row(Modifier.fillMaxWidth().testTag("row"), verticalAlignment = Alignment.CenterVertically) {
        Text("Sync your notes across every device you own", Modifier.weight(1f).testTag("description"))
        Button({}, Modifier.width(120.dp).testTag("sync")) { Text("Sync") }
        Button({}, Modifier.width(120.dp).testTag("later")) { Text("Later") }
    }
    // 3. Ellipsis: one line in a fixed width fits at font scale 1 and is cut at larger scales.
    Text("Account and privacy", Modifier.width(170.dp).testTag("setting"), maxLines = 1, overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.titleMedium)
}

/** The same content laid out with care: no findings expected at any width or font scale. */
@Composable
fun CleanScreen() = Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
    Text("NEW", Modifier.background(MaterialTheme.colorScheme.primaryContainer).padding(horizontal = 6.dp))
    Text("Weekly planning review and goals", style = MaterialTheme.typography.titleLarge)
    Text("Sync your notes across every device you own")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Button({}) { Text("Sync") }; Button({}) { Text("Later") } }
    Text("Account and privacy", style = MaterialTheme.typography.titleMedium)
}

/** Tabs of fixed width, labelled from string resources: they fit in English and cut in the en-XA pseudo-locale. */
@Composable
fun TabsScreen() = Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    for ((tag, id) in listOf("tab-home" to R.string.rl_fixture_tab_home, "tab-settings" to R.string.rl_fixture_tab_settings, "tab-help" to R.string.rl_fixture_tab_help)) {
        Text(androidx.compose.ui.res.stringResource(id), Modifier.width(84.dp).testTag(tag), maxLines = 1, overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.titleMedium)
    }
}

/** Text cut each way: a fixed-height box cuts lines (vertical), a one-line label in a narrow box is cut at the end
 *  (horizontal, no ellipsis). */
@Composable
fun ClippingScreen() = Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
    Box(Modifier.width(220.dp).height(40.dp).clipToBounds().testTag("tall-box")) {
        Text("Your subscription renews on the first of every month, and you can change it any time.", Modifier.testTag("tall"))
    }
    Text("Download the complete annual report", Modifier.width(140.dp).testTag("wide"), softWrap = false, maxLines = 1)
}


/** A View screen: a TextView with an ellipsis, for the View reader. */
fun clippingViews(activity: android.app.Activity): android.view.View = android.widget.LinearLayout(activity).apply {
    orientation = android.widget.LinearLayout.VERTICAL
    addView(android.widget.TextView(activity).apply {
        id = android.view.View.generateViewId()
        text = "Notifications and reminders for every device you own"
        maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END; textSize = 16f
        layoutParams = android.widget.LinearLayout.LayoutParams((160 * resources.displayMetrics.density).toInt(), android.view.ViewGroup.LayoutParams.WRAP_CONTENT)
    })
}
