# ResponsiveLint for Android

Check a Jetpack Compose or View screen at different widths, text sizes and themes. An ordinary unit test draws your real layout, so you need no phone and no emulator. One command then turns the measurements into a report.

## 1. Add the library

Add `android/responsivelint-android/src/main/kotlin` from this repository to your module’s test sources. On the test classpath it needs:

- Compose UI and Foundation
- `activity-compose`
- Robolectric 4.16 or newer
- JUnit 4

Enable Compose and Android resources in unit tests. The [example build file](responsivelint-android/build.gradle.kts) shows the dependencies and settings.

## 2. Write the test

Replace the theme, the screen and the sample data with your own.

```kotlin
import dev.responsivelint.android.ResponsiveLint
import dev.responsivelint.android.Theme
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class HomeLayoutTest {
    @Test fun home() {
        ResponsiveLint.sweep("Home") { render ->
            AppTheme(dark = render.theme == Theme.Dark) { HomeScreen(previewState()) }
        }
    }
    @Test fun homeWithMenu() {
        ResponsiveLint.sweep("Home", state = "menu open") { render ->
            AppTheme(dark = render.theme == Theme.Dark) { HomeScreen(previewState(menuOpen = true)) }
        }
    }
}
```

Each call to `sweep` checks one state of a screen. The test doesn’t tap through the app, so give it a version of the screen with the menu already open.

## 3. Run it and read the report

Run from the Gradle project root. For a module called `app`, the default output is under `app/build`. If you set `responsivelint.out`, use that path instead.

```bash
./gradlew :app:testDebugUnitTest
npx responsivelint android app/build/responsivelint --html android-report.html
```

## Change what it tries

- The default sweep (one run across the chosen settings) is 13 widths from 320 to 1280 density-independent pixels (dp), font scales 0.85, 1, 1.3, 1.5 and 2, and light and dark: 130 renders per state. Pass `Sweep(...)` to change it.
- Compose screens are read from the semantics tree: line boxes from `TextLayoutResult`, `maxLines` and ellipsis, clipping and clickable nodes. Use `Modifier.testTag` for readable keys. View screens (`ResponsiveLint.sweepViews`) are read from `TextView` layouts, `getEllipsisCount` and `getGlobalVisibleRect`.
- The Android report uses dp, lists the font scales and themes for each finding, gives Compose fixes and shows each finding on its render. An ellipsis that appears only above font scale 1 is a warning: "Text cut off at larger font sizes".
- `Sweep(locales = listOf("", "en-rXA", "ar-rXB"))` adds Android's pseudo-locales. Only text from string resources changes, and the build needs `isPseudoLocalesEnabled = true`. What breaks only there is reported as `longer-text`.
- `Sweep(itemCounts = listOf(null, 0, 1, 50))` gives the content `render.items`, for screens that take a list: pass that many items, or the real data when it is null. What breaks only at a count is reported as `more-items`. The scroll-fade checks are web-only for now.
- Clipped text is reported as cut vertically or horizontally, from `TextLayoutResult` (`didOverflowWidth`, `didOverflowHeight`, `maxLines`, ellipsis per line) and from View `getEllipsisCount`.
- Silence a rule with `Modifier.responsiveLintIgnore("clipped-text")`.

## What it can’t see

- **Live data, navigation and the network.** It sees only what your test draws.
- **Flutter and React Native.**
- **Colour, contrast and Compose `alpha`.** So `hidden-control` works for Views only.
- **The exact letters of a real phone.** Robolectric’s fonts and text shaping are close but not identical. Check a finding on a device before a large change.

The snapshot format that connects the two halves is in [docs/snapshot-format.md](../docs/snapshot-format.md).
