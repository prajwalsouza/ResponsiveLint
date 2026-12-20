package dev.responsivelint.android

import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Renders the planted and clean screens with no device. The snapshots go to .responsivelint/android, and
 * `node --test test/android.test.js` checks the findings the command line gets from them.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class PlantedTest {
    private val sweep = Sweep(widthsDp = (320..800 step 80).toList(), heightDp = 1400, fontScales = listOf(1f, 1.5f, 2f), themes = listOf(Theme.Light, Theme.Dark))

    @Test fun inheritedIgnores() {
        val one = sweep.copy(widthsDp = listOf(320), fontScales = listOf(2f), themes = listOf(Theme.Light))
        val json = ResponsiveLint.sweep("Ignored", sweep = one) { r ->
            FixtureTheme(r) {
                androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.responsiveLintIgnore("clipped-text", "larger-text")) {
                    PlantedScreen()
                }
            }
        }.single().readText()
        val rules = "\"ignore\":[\"clipped-text\",\"larger-text\"]"
        assertTrue(clipOf(json, "#setting")?.contains(rules) == true)
        assertTrue(json.substringAfter("\"controls\":[").substringBefore("],\"boxes\"").contains(rules))
    }

    @Test fun planted() {
        val files = ResponsiveLint.sweep("Planted", sweep = sweep) { r -> FixtureTheme(r) { PlantedScreen() } }
        assertTrue(files.size == 7 * 3 * 2)
        val narrow = File(files.first().parentFile, "w320-f2.00-light.json").readText()
        assertTrue("texts are read with their line boxes", narrow.contains("\"key\":\"#description\"") && narrow.contains("\"rects\":[{"))
        assertTrue("the cut setting is seen at font scale 2", clipOf(narrow, "#setting")?.contains("\"ellipsis\":true") == true)
        val plain = File(files.first().parentFile, "w800-f1.00-light.json").readText()
        assertTrue("no cut at font scale 1", clipOf(plain, "#setting") == null)
        assertTrue("buttons are read as controls", plain.contains("\"key\":\"#sync\""))
        assertTrue("a screenshot is saved", File(files.first().parentFile, "w800-f1.00-light.png").length() > 1000)
    }

    /** The clip record for a key, as text: clips are the only records with a rect right after the text. */
    private fun clipOf(json: String, key: String): String? =
        json.substringAfter("\"clips\":[", "").substringBefore("],\"controls\"").split("},{\"key\"").firstOrNull { it.contains("\"$key\"") }

    @Test fun pseudoLocale() {
        val files = ResponsiveLint.sweep("Tabs", sweep = sweep.copy(fontScales = listOf(1f), themes = listOf(Theme.Light), locales = listOf("", "en-rXA"))) { r ->
            FixtureTheme(r) { TabsScreen() }
        }
        val xa = files.first { it.name.startsWith("en-rXA-w320") }.readText()
        assertTrue("en-XA text is pseudo-localised: " + xa.take(400), xa.contains("[Šéţţîñĝš") || xa.contains("[Š"))
        assertTrue("English fits", clipOf(files.first { it.name.startsWith("w320") }.readText(), "#tab-settings") == null)
    }

    @Test fun clipping() {
        val one = sweep.copy(fontScales = listOf(1f), themes = listOf(Theme.Light))
        val files = ResponsiveLint.sweep("Clipping", sweep = one) { r -> FixtureTheme(r) { ClippingScreen() } }
        val j = files.first { it.name.startsWith("w320") }.readText()
        val tall = clipOf(j, "#tall"); val wide = clipOf(j, "#wide")
        assertTrue("vertical cut: $tall", tall != null && tall.contains("\"clipsY\":true") && tall.contains("\"clipsX\":false"))
        assertTrue("horizontal cut: $wide", wide != null && wide.contains("\"clipsX\":true") && wide.contains("\"clipsY\":false"))
        val views = ResponsiveLint.sweepViews("ClippingViews", sweep = one) { a, _ -> clippingViews(a) }
        val v = views.first { it.name.startsWith("w320") }.readText()
        assertTrue("View ellipsis: " + v.take(600), v.contains("\"toolkit\":\"views\"") && v.contains("\"kind\":\"ellipsis\""))
    }

    @Test fun clean() {
        ResponsiveLint.sweep("Clean", sweep = sweep) { r -> FixtureTheme(r) { CleanScreen() } }
    }
}
