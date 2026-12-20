package dev.responsivelint.android

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ViewRootForTest
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import java.io.File
import java.time.Duration

/** Light or dark system theme. The content decides what to do with it (usually MaterialTheme colours). */
enum class Theme { Light, Dark }

/**
 * What to sweep. Widths and heights are in dp. Every combination of width, font scale and theme is one render,
 * so keep the lists short: the defaults are 13 widths x 5 font scales x 2 themes = 130 renders per state.
 */
data class Sweep(
    val widthsDp: List<Int> = (320..1280 step 80).toList(),
    val heightDp: Int = 800,
    val fontScales: List<Float> = listOf(0.85f, 1f, 1.3f, 1.5f, 2f),
    val themes: List<Theme> = listOf(Theme.Light, Theme.Dark),
    /** Save a PNG of each render next to its snapshot (needs @GraphicsMode(NATIVE)). */
    val screenshots: Boolean = true,
    /** How long the clock runs after setContent before measuring, so entry animations finish. */
    val settle: Duration = Duration.ofMillis(800),
    /** Screen density qualifier. Layout is in dp either way; this sets the screenshot resolution. */
    val density: String = "xhdpi",
    /**
     * Locales as resource qualifiers. The first is the baseline. "en-rXA" (accented, longer) and "ar-rXB"
     * (right to left) are Android's pseudo-locales: they change only text from string resources, and the
     * build needs isPseudoLocalesEnabled = true. The report shows what breaks only in the other locales.
     */
    val locales: List<String> = listOf(""),
    /**
     * List sizes to try, for screens that take a list: the content reads `render.items` (null = the real data)
     * and shows that many items. The report shows what breaks only at another count.
     */
    val itemCounts: List<Int?> = listOf(null),
)

/** One render: what the content sees. */
data class Render(val widthDp: Int, val heightDp: Int, val fontScale: Float, val theme: Theme, val locale: String = "", val items: Int? = null)

/**
 * ResponsiveLint for Android, no-device mode. Call it from a Robolectric test:
 *
 * ```
 * @RunWith(RobolectricTestRunner::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
 * class HomeLayoutTest {
 *   @Test fun home() { ResponsiveLint.sweep("Home") { render -> AppTheme(dark = render.theme == Theme.Dark) { HomeScreen() } } }
 * }
 * ```
 *
 * Each render is written to `<out>/<screen>/<state>/w360-f1.00-light.json` (and `.png`). Then run
 * `npx responsivelint android <out>` to get the findings. States are test steps: call sweep again with
 * another `state` name and content that starts in that state.
 */
object ResponsiveLint {
    /** Where snapshots go: the `responsivelint.out` system property, else `build/responsivelint`. */
    var out: File = File(System.getProperty("responsivelint.out") ?: "build/responsivelint")

    fun sweep(screen: String, state: String = "start", sweep: Sweep = Sweep(), content: @Composable (Render) -> Unit): List<File> =
        run(screen, state, sweep) { activity, render -> (activity as ComponentActivity).setContent { content(render) } }

    /** The same sweep for a View-based screen: return the root view for the render. */
    fun sweepViews(screen: String, state: String = "start", sweep: Sweep = Sweep(), content: (Activity, Render) -> View): List<File> =
        run(screen, state, sweep) { activity, render -> activity.setContentView(content(activity, render)) }

    /**
     * The same sweep for an app's own activity (its launcher activity, for example), with no test content: each
     * render builds and starts the activity with the render's size, font scale and night mode. For surveys of
     * many apps, where writing a composable per screen is not possible.
     */
    fun sweepActivity(screen: String, activity: Class<out Activity>, state: String = "start", sweep: Sweep = Sweep()): List<File> =
        run(screen, state, sweep, host = activity) { _, _ -> }

    private fun run(screen: String, state: String, sweep: Sweep, host: Class<out Activity>? = null, show: (Activity, Render) -> Unit): List<File> {
        val dir = File(out, "${slug(screen)}/${slug(state)}").apply { mkdirs() }
        val written = mutableListOf<File>()
        for (items in sweep.itemCounts) for (locale in sweep.locales) for (theme in sweep.themes) for (fontScale in sweep.fontScales) for (w in sweep.widthsDp) {
            val render = Render(w, sweep.heightDp, fontScale, theme, locale, items)
            val lang = if (locale.isEmpty()) "" else "$locale-"
            RuntimeEnvironment.setQualifiers("${lang}w${w}dp-h${sweep.heightDp}dp-${if (theme == Theme.Dark) "night" else "notnight"}-${sweep.density}")
            RuntimeEnvironment.setFontScale(fontScale)
            // A plain host activity with no action bar and the render's light or dark window, so the screen
            // fills the window as it does in the app.
            val controller = Robolectric.buildActivity(host ?: ComponentActivity::class.java)
            if (host == null) controller.get().setTheme(if (theme == Theme.Dark) android.R.style.Theme_Material_NoActionBar else android.R.style.Theme_Material_Light_NoActionBar)
            controller.setup()
            try {
                val activity = controller.get()
                show(activity, render)
                shadowOf(Looper.getMainLooper()).idleFor(sweep.settle)
                shadowOf(Looper.getMainLooper()).idle()
                val root = activity.window.decorView
                val name = (if (items == null) "" else "n$items-") + (if (locale.isEmpty()) "" else "$locale-") + "w$w-f${"%.2f".format(java.util.Locale.ROOT, fontScale)}-${theme.name.lowercase()}"
                val snap = Snapshot(screen, state, render, root.resources.displayMetrics.density, root.width, root.height)
                val content = activity.findViewById<ViewGroup>(android.R.id.content)
                readTree(content, snap)
                if (sweep.screenshots) screenshot(root)?.let { png ->
                    File(dir, "$name.png").outputStream().use { png.compress(Bitmap.CompressFormat.PNG, 100, it) }
                    png.recycle()
                    snap.screenshot = "$name.png"
                }
                File(dir, "$name.json").also { it.writeText(snap.toJson()); written += it }
            } finally {
                controller.pause().stop().destroy()
            }
        }
        return written
    }

    /** Compose roots are read through their semantics tree; a screen without one through the View tree. */
    private fun readTree(view: View, snap: Snapshot) {
        val roots = mutableListOf<ViewRootForTest>()
        fun find(v: View) { if (v is ViewRootForTest) roots += v else if (v is ViewGroup) for (i in 0 until v.childCount) find(v.getChildAt(i)) }
        find(view)
        if (roots.isEmpty()) ViewReader(snap).read(view) else roots.forEach { ComposeReader(snap, it).read() }
    }

    private fun screenshot(root: View): Bitmap? = try {
        if (root.width <= 0 || root.height <= 0) null
        else Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888).also { root.draw(Canvas(it)) }
    } catch (e: Throwable) { null }

    internal fun slug(s: String) = s.trim().replace(Regex("[^A-Za-z0-9._-]+"), "-").trim('-').ifEmpty { "screen" }
}
