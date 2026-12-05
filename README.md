# ResponsiveLint

## What it does

ResponsiveLint finds where a web page's layout breaks as the window changes width. It opens the page in Chromium, tries clicks that can open menus or panels, and checks the starting layout and the states it finds. It compares the same element at nearby widths, so it can catch a problem that appears only between two breakpoints.

```text
▲ width-outlier  Breaks only in a narrow band of widths  high confidence
  element   "Citation style for papers, as used in psychology, education "  body>main:nth-child(2)>div:nth-child(1)>b:nth-child(1)
  where     944–992 px · Default · after clicking button "Show details"
  measured  lines 13, wordsPerLine 1   neighbours lines 1, wordsPerLine 13
```

This finding points to the element whose text jumps from one line to 13. Resize the page to a width in the reported range to see it.

## Quick start

With Node.js 20 or newer, start your site's dev server. In another terminal, run this with your site's address.

```sh
npx responsivelint http://localhost:5173
```

The first run needs Chromium. If you see `ResponsiveLint could not find Chromium. Run: npx playwright install chromium`, run the install command and try again.

If you are running ResponsiveLint via `npx` without installing it in your project, use the Playwright version that matches ResponsiveLint 0.3.0.

```sh
npx --yes --package=playwright@1.59.1 playwright install chromium
```

You can also pass a built site folder. Add report options to save the findings alongside the terminal output.

```sh
npx responsivelint ./dist --json report.json --html report.html
```

## Use it in the page

Add this script to a local development page. The URL loads the browser build from npm through jsDelivr.

```html
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.3.0/dist/responsivelint.js" data-ui data-sweep></script>
```

- Findings appear once each in DevTools with a reference to the affected element.
- `data-ui` outlines problems and lists them in a panel.
- `data-sweep` checks widths in a hidden copy of the current page. Use the command line when you want to explore click states.
- `data-anywhere` enables startup on other hosts. Automatic startup normally runs on `localhost`, `127.0.0.1`, `[::1]`, `*.localhost`, `*.test` and `file:` pages.

In DevTools, call `window.ResponsiveLint.check()` to check the current width, `await window.ResponsiveLint.sweep()` to sweep widths, or `window.ResponsiveLint.ui(false)` to close the panel. Read the results from `window.ResponsiveLint.findings`.

## Replay a finding

A replay walks you to each problem. A bar at the bottom shows Previous, "3 of 7", Next and close, with the finding's title, where it happens, the first thing to try and its fix skill. Every step starts from zero: the page loads fresh at 1280 px, the clicks that led to the state are repeated, the width changes to one inside the finding's band, and the element is outlined with a pointer and a short label such as "Text covers other text · 720 px". The arrow keys move between findings and Escape closes the bar.

From the command line, the replay opens a visible Chromium window.

```sh
npx responsivelint http://localhost:5173 --replay
npx responsivelint replay report.json
npx responsivelint replay report.json http://localhost:5174
```

The first command checks the page, prints the report and then starts the replay. The second replays a saved `--json` report. Add a base URL, as in the third, when the dev server now runs at another address. A report of a folder serves that folder again. The replay keeps the check's safety rules: local and test hosts only unless `--allow-remote`, no POST, PUT, PATCH or DELETE requests, and no pages from other sites.

In the page, the replay shows each step in a visible copy of the page, in a frame set to the finding's width and scaled down when it is wider than the window.

```html
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.3.0/dist/responsivelint.js" data-ui="replay" data-sweep></script>
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.3.0/dist/responsivelint.js" data-ui="replay" data-report="/report.json"></script>
```

- `data-ui="replay"` starts the replay once the page's own check, and the sweep when asked for, has finished. The `data-ui` panel also has a Replay button.
- `data-report` replays a report from the command line instead. Its findings carry their clicks. Findings found on the live page have none, because clicks you made before are not recorded, so they replay in the starting state and the bar says so.
- `await window.ResponsiveLint.replay(findings)` starts it from DevTools. It returns `{go(i), close(), index, frame, steps}`.
- The frame shares this site's storage. The replay sets the report's `--storage` values while it runs and puts the old values back when it closes. Inside the frame it blocks POST, PUT, PATCH and DELETE requests made with `fetch` or `XMLHttpRequest`.

## Slow apps and rate limits

These options control how long ResponsiveLint waits and how fast it acts. They apply to state discovery, the width sweep and the replay. The script tag accepts the same names as `data-` attributes. Values are in milliseconds.

| Command line | Script tag | What it does | Default |
| --- | --- | --- | --- |
| `--wait 300` | `data-wait="300"` | Pauses after the page loads. | 300 |
| `--click-wait 300` | `data-click-wait="300"` | Pauses after each click, once no requests are pending. The wait for pending requests stops after 5 s. | 300 |
| `--click-timeout 3000` | `data-click-timeout="3000"` | Sets how long to wait for a control to appear before giving up on it. | 3000 |
| `--pace 0` | `data-pace="0"` | Sets the least time between two page loads or clicks, for servers with rate limits. | 0 |

After a click, ResponsiveLint waits until the page has had no pending requests for 250 ms, then for fonts and animations, then for `--click-wait`. Raise `--click-wait` for a panel that opens on a timer. Use `--pace 1000` to load or click at most once a second. Raise `--wait` for an app that shows a loading screen or fades its controls in after it loads: controls that are still transparent then are reported as hidden. Some pages reload themselves when the width crosses a breakpoint. ResponsiveLint opens the state again at that width and names those widths in its log.

## Larger text, longer text and more items

A layout can be fine with the page's own text and break as soon as a person raises the text size, a translation runs longer, or the data holds more items. In normal and aggressive mode, after the width sweep, ResponsiveLint changes its own copy of the page (never the reader's) in one way at a time. It sweeps again at 10 widths in the starting state and up to 3 discovered states. It reports only problems the page as it is does not have, each at the most believable change that causes it:

| Rule | What changes |
| --- | --- |
| `larger-text` | The browser's default text size is set to 125%, 150% and 200% (WCAG 1.4.4). Text in rem, em or % grows; text in px does not, the same as in a real browser. Page zoom is already covered by the width sweep. |
| `text-spacing` | WCAG 1.4.12: line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em and paragraph spacing 2em. |
| `longer-text` | Real translations first, when the page links same-origin `hreflang` alternates or answers `Accept-Language` (the two longest of German, Finnish, Dutch, Russian, French, Polish and Greek). Then pseudo-translation: accented, bracketed text grown by length (up to 5 characters +200%, 6–10 +100%, 11–20 +80%, 21–70 +40%, longer +30%). Text marked `translate="no"`, code, `kbd`, `pre`, `time`, numbers, dates and `aria-hidden` text keep their words. Then each list item gets the longest text any sibling holds, and fields are filled to their `maxlength`. Doubled growth is graded as a note. |
| `more-items` | Every list gets 0, 1, 3, 50 and 500 items, cloned from its real ones. Lists are found by role and tag, and by three or more siblings with the same structure. 0-item findings are notes, because your app may show its own empty state. |

Each finding names the problem it causes in `underlying` (for example `text-overlap` or `clipped-text`) and how much it took in `variant.amount` (`150%`, `+40%`, `German`, `50 items`). Replay repeats the change. Use `--no-stress` to turn it off, `--text-sizes 125,150,200`, `--locales de,fi` and `--stress-states 3` to tune it, or `data-rl-ignore="longer-text"` (and so on) on an element.

### Combining changes

Real use stacks changes: a larger text size and a German translation, or text spacing and a long list. By default the sweep changes one thing at a time. `--combine` chooses how changes are combined:

| Mode | What it renders | Cost |
| --- | --- | --- |
| `one` (default) | Each change on its own, at 10 widths in each state. | about 13 changes × 10 widths × states |
| `pairs` | A covering set: every pair of levels (a width and a text size, a text size and a translation, a state and a list size) appears together at least once. | a few dozen renders per state |
| `all` | Every combination of width, state, text size, spacing, longer text and list size. | thousands of renders: slow |
| `smart` | Screens each change on its own at a few widths, then spends a budget (`--budget`, by default what `one` takes) where problems are likely. | your budget |

How `smart` decides what to render next:

- **Each change has a belief** (a Beta distribution): how often renders with it showed a problem the page without changes does not have. Most changes break nothing, so the belief starts low. A combination is worth trying when at least one of its changes has broken something. Each round draws from the beliefs (Thompson sampling), so a change that looked harmless still gets an occasional try.
- **How full each box is.** ResponsiveLint measures how much of each clipping box its text fills. Text growth multiplies, so a label 77% full at 150% text and 71% full with pseudo-text is predicted to overflow with both, even though neither breaks it alone.
- **Stress rarely fixes a layout.** A combination that a rendered one already pushes harder than, at the same width and state, is skipped: it can only show what was already seen.
- **Milder triggers.** A problem seen at 200% text may already happen at 125%. Points more believable than a problem's mildest trigger so far are worth a try, weighted by how likely the problem is to show there.

A problem that only a combination causes is reported as `combined-stress` ("Breaks only when changes combine"), naming every change, and replay repeats them all. A problem that one change alone causes is reported under that change, as before.

Compare the modes on your own app with `scripts/bench-combine.mjs` (`--pool` saves every rendered combination of a web run; `responsivelint android <dir> --compare-modes` does it for Android, where the Kotlin sweep already renders every combination).

The checks for lists and scroll edges also run at every width: a row of items that neither wraps nor scrolls (`list-overflow`), and a scroll fade that shows at the start, stays at the end, shows when nothing scrolls, or does not match the background behind it (`scroll-fade`). They also catch a last item that cannot be scrolled clear of a fade or a sticky bar (`last-item-covered`).

## Padding, alignment and spacing

Whether a layout is well aligned is partly taste, so ResponsiveLint does not score it against a style guide. It measures the page against its own structure and reports where that structure breaks as the width, the text size or the content changes:

| Rule | What breaks |
| --- | --- |
| `text-past-padding` | Text in a box with visible edges leaves its padding (within a third of the padding from the edge), touches a border, or runs past the edge. |
| `off-center-text` | A one-line label in a button, chip or tab is no longer centred vertically (a note). |
| `near-miss-alignment` | Siblings in a column share a left edge and one misses it by 1.5–4 px: too little to look intended. |
| `uneven-spacing` | Items of one kind keep a steady gap, and one gap differs. |
| `proximity` | The parts of one item (a title and its description) are further apart than two items are, so the list reads as the wrong groups (Gestalt proximity). |

A spacing finding the page has at every width is taken as its design and not reported, except text that runs past its box's edge. The rest appear only at some widths, or (as `larger-text`, `longer-text` and so on) only after a stress change. Each finding says what it measured in pixels. On Android the same alignment, rhythm and proximity rules run on the Compose layout; padding needs backgrounds and borders, which Compose semantics do not expose.

## Fixing findings

Every finding suggests what to try, in order of what was measured, and links a fix skill for coding agents. `--fix suggest` goes further: for each finding it tries fix recipes (for example `height` → `min-height`, or letting a row wrap). It verifies each one by editing the page's own CSS rule in ResponsiveLint's copy of the page and checking again with and without the stress change. Then it writes the fixes that pass as patches, with before and after screenshots. `--fix approve` applies the patches you approve; `--fix auto` applies them all to a clean git tree. The fixer is off by default and is a separate module that loads only with `--fix`. See [docs/fix.md](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/fix.md).

## Android, no device

ResponsiveLint can also check an Android app's Jetpack Compose or View screens without an emulator or a phone. A small Kotlin library renders the app's real layout in a Robolectric test with native graphics. It sweeps window widths, font scales, and light and dark themes, then writes one snapshot per render. The same rules as on the web then turn the snapshots into findings. Font scale is a second sweep axis, so the self-comparison also finds an element that breaks at only one font size.

```kotlin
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

```bash
./gradlew testDebugUnitTest
npx responsivelint android build/responsivelint --html android-report.html
```

- The default sweep is 13 widths from 320 to 1280 dp, font scales 0.85, 1, 1.3, 1.5 and 2, and light and dark: 130 renders per state. Pass `Sweep(...)` to change it.
- States are test steps. Call `sweep` again with another `state` name and content that starts in that state. The library does not tap through the app.
- Compose screens are read from the semantics tree: line boxes from `TextLayoutResult`, `maxLines` and ellipsis, clipping and clickable nodes. Use `Modifier.testTag` for readable keys. View screens (`ResponsiveLint.sweepViews`) are read from `TextView` layouts, `getEllipsisCount` and `getGlobalVisibleRect`.
- The Android report uses dp, lists the font scales and themes for each finding, gives Compose fixes and shows each finding on its render. An ellipsis that appears only above font scale 1 is a warning: "Text cut off at larger font sizes".
- `Sweep(locales = listOf("", "en-rXA", "ar-rXB"))` adds Android's pseudo-locales. Only text from string resources changes, and the build needs `isPseudoLocalesEnabled = true`. What breaks only there is reported as `longer-text`.
- `Sweep(itemCounts = listOf(null, 0, 1, 50))` gives the content `render.items`, for screens that take a list: pass that many items, or the real data when it is null. What breaks only at a count is reported as `more-items`. The scroll-fade checks are web-only for now.
- Clipped text is reported as cut vertically or horizontally, from `TextLayoutResult` (`didOverflowWidth`, `didOverflowHeight`, `maxLines`, ellipsis per line) and from View `getEllipsisCount`.
- Silence a rule with `Modifier.responsiveLintIgnore("clipped-text")`.
- The library is in [android/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/android). It is not yet on Maven Central. Add `android/responsivelint-android/src/main/kotlin` to your module's test sources. It needs Compose UI, `activity-compose`, Robolectric 4.16 or newer and JUnit 4 on the test classpath.
- Limits: there is no live app state, navigation or network, only what your test composes. Flutter and React Native are not covered in this mode. Colour, contrast and Compose `alpha` are not read, so `hidden-control` works for Views only. Robolectric's fonts and text shaping are close to a device's but not identical. Check a finding on a device before a large refactor.

The snapshot format that connects the two halves is in [docs/snapshot-format.md](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/snapshot-format.md).

## What it checks

- [text-overlap](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/text-overlap.md) finds visible text drawn over other text.
- [squashed-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/squashed-text.md) finds text squeezed to about one word per line.
- [broken-word](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/broken-word.md) finds a word split across lines because its box is narrower than the word.
- [clipped-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/clipped-text.md) finds text partly hidden by its box, vertically or horizontally: `overflow: hidden`, `contain: paint`, `clip-path`, a small scroll box with a hidden scrollbar, text that spills out of a fixed-height box, and line clamps (as notes). Only text counts, not images.
- [page-overflow](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/page-overflow.md) names the element that makes the page scroll sideways.
- [hidden-control](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/hidden-control.md) finds clickable controls that are fully transparent at rest.
- [width-outlier](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/width-outlier.md) finds elements that break only in a narrow range of widths.
- [disappears-in-band](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/disappears-in-band.md) finds controls that disappear only in a narrow range of widths.
- [list-overflow](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/list-overflow.md), [scroll-fade](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/scroll-fade.md), [last-item-covered](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/last-item-covered.md) and [empty-list](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/empty-list.md) check lists and scroll edges.
- [text-past-padding](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/text-past-padding.md), [off-center-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/off-center-text.md), [near-miss-alignment](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/near-miss-alignment.md), [uneven-spacing](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/uneven-spacing.md) and [proximity](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/proximity.md) check padding, alignment and spacing. See [Padding, alignment and spacing](#padding-alignment-and-spacing).
- [larger-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/larger-text.md), [text-spacing](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/text-spacing.md), [longer-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/longer-text.md) and [more-items](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/more-items.md) report what breaks only after a change, and [combined-stress](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/combined-stress.md) what breaks only when changes combine. See [Larger text, longer text and more items](#larger-text-longer-text-and-more-items).

## Options

The default sweep checks widths from 320 to 1920 px in 48 px steps and includes the endpoint. Use `--step 1` to check every whole-pixel width in a range. State discovery checks one click from the starting page.

| Option | What it does |
| --- | --- |
| `--mode quick\|normal\|aggressive` | Quick checks four widths with no extra states. Normal checks up to eight extra states. Aggressive uses 24 px steps and up to 20 extra states. |
| `--only text,overflow` | Runs only the named rules or rule groups. Groups are `text`, `overlap`, `visibility`, `overflow`, `sweep`, `stress` and `scroll`. |
| `--skip sweep` | Skips the named rules or groups. Separate multiple names with commas. |
| `--from 320 --to 1920 --step 48` | Sets the starting width, ending width and spacing in pixels. |
| `--states 8` | Caps the number of extra states to check. Use `0` for the starting page only. |
| `--route '#/settings'` | Starts at a path or hash route of the target. |
| `--storage key=value` | Sets a localStorage value before loading the page. Repeat for more values. |
| `--json report.json` | Saves findings and run details as JSON. |
| `--html report.html` | Saves a report you can open in a browser. |
| `--evidence 12` | Takes screenshots for the first N findings where evidence is available. HTML reports default to 12. |
| `--min-confidence high\|medium` | Hides findings below the chosen confidence level. |
| `--strict` | Treats warnings as failures too. |
| `--allow-remote` | Allows a target outside the local and test hosts. |
| `--wait`, `--click-wait`, `--click-timeout`, `--pace` | Timing for slow apps and rate limits. See [Slow apps and rate limits](#slow-apps-and-rate-limits). |
| `--no-stress`, `--text-sizes`, `--locales`, `--stress-states` | The larger-text, longer-text and more-items sweep. See [Larger text, longer text and more items](#larger-text-longer-text-and-more-items). |
| `--combine one\|pairs\|all\|smart`, `--budget N`, `--pool file.json` | How stress changes are combined. See [Combining changes](#combining-changes). |
| `--fix suggest\|approve\|auto`, `--approvals file.json`, `--fix-root` | Verified fix patches. See [Fixing findings](#fixing-findings). |
| `--replay` | Steps through the findings in a visible browser after the check. See [Replay a finding](#replay-a-finding). |

Exit code `0` means no findings met the failure threshold. Code `1` means the report contains errors, or warnings with `--strict`. Code `2` means the command failed to run or received an unknown option.

## Use in CI

This GitHub Actions workflow assumes `npm run dev` starts your site on port 5173. The report uploads even when layout findings fail the job.

```yaml
name: ResponsiveLint
on: [push, pull_request]
jobs:
  layout:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx --yes --package=playwright@1.59.1 playwright install --with-deps chromium
      - run: |
          npm run dev &
          curl --fail --retry 15 --retry-connrefused --retry-delay 1 http://localhost:5173 > /dev/null
          npx --yes responsivelint@0.3.0 http://localhost:5173 --html report.html
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: responsivelint-report
          path: report.html
```

## For AI agents

Start with [llms.txt](https://github.com/prajwalsouza/ResponsiveLint/blob/main/llms.txt). The skills in
[agents/skills](https://github.com/prajwalsouza/ResponsiveLint/tree/main/agents/skills) are short guides an agent loads when it needs them:

| Skill | Load it to |
| --- | --- |
| [responsivelint](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint/SKILL.md) | Run a check and read the report |
| [responsivelint-fix](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix/SKILL.md) | Work through a report and pick the right fix skill |
| [responsivelint-fix-overlap](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-overlap/SKILL.md) | Fix `text-overlap` |
| [responsivelint-fix-cramped-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-cramped-text/SKILL.md) | Fix `squashed-text`, `clipped-text` and `width-outlier` |
| [responsivelint-fix-overflow](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-overflow/SKILL.md) | Fix `page-overflow` |
| [responsivelint-fix-controls](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-controls/SKILL.md) | Fix `hidden-control` and `disappears-in-band` |

Every finding names its fix skill, so an agent loads only what the report needs. The skills also ship in the
npm package, in `node_modules/responsivelint/agents/skills/`. To install them, copy the folders into your
project's `.claude/skills/` or `.agents/skills/`, one folder per skill:

```sh
cp -R node_modules/responsivelint/agents/skills/* .claude/skills/
```

Run with `--json report.json`. The top-level `widths`, `states` and `timing` say what was checked and how. Each state lists the clicks that reach it in `actions`. Each finding has:

| Field | Meaning |
| --- | --- |
| `rule`, `severity`, `confidence` | What was found and how sure the check is |
| `elements` | The element: a CSS selector in `key` and its visible `text` |
| `bands`, `states` | The widths in pixels and the states (clicks) where it happens |
| `measured`, `expected` | What was measured; for sweep rules, the same element at nearby widths |
| `why` | Why it is a problem |
| `tries` | The usual causes and their fixes, most likely first, ordered by what was measured |
| `skill` | The fix skill: `name`, `file` in the package, `url` |
| `guide`, `suppress` | The rule guide, and the attribute that silences the rule when a layout is intended |
| `replay` | How to reproduce it from zero: load `url` at `startWidth` with `storage`, do the clicks in `actions`, then set `width` |

## Ignoring and safety

Use `data-rl-ignore="rule-name"` on an element or its container for an intentional layout. Use `data-rl-ignore` without a value to suppress all rules there. Add `data-rl-never` to a control or its container to keep the command from clicking it.

The command accepts local and test hosts by default. Use `--allow-remote` to check another host. During a check it blocks POST, PUT, PATCH and DELETE requests and navigation to other sites. It dismisses dialogs, skips form submit controls, avoids typing into fields and skips controls with names that suggest actions such as deleting, paying or sending.

## Important files

| Where | What you will find |
| --- | --- |
| [bin/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/bin) | The terminal command and its options. |
| [src/core/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/core) | Page measurements (`measure.js`), the shared rules (`rules.js`, `analyze.js`), the replay recipe, the highlighter and the replay bar. |
| [src/cli/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/cli) | The browser runner, the command-line replay and report writers. |
| [src/browser/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/browser) | The script tag entry point, page overlay and in-page replay. |
| [src/android/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/android) | The `responsivelint android` report: reads snapshots, sweeps width and font scale, gives Compose fixes. |
| [android/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/android) | The Kotlin library for Android no-device mode, with a planted Compose fixture and its tests. |
| [docs/snapshot-format.md](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/snapshot-format.md) | The platform-neutral snapshot the rules read. |
| [CHANGELOG.md](https://github.com/prajwalsouza/ResponsiveLint/blob/main/CHANGELOG.md) | What changed in each release. |
| [docs/rules/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/docs/rules) | A guide for each rule. |
| [agents/skills/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/agents/skills) | Agent Skills: running a check, and one fix skill per group of rules. |
| [src/core/stress.js](https://github.com/prajwalsouza/ResponsiveLint/blob/main/src/core/stress.js), [variants.js](https://github.com/prajwalsouza/ResponsiveLint/blob/main/src/core/variants.js), [lists.js](https://github.com/prajwalsouza/ResponsiveLint/blob/main/src/core/lists.js) | The stress variants, list detection and the scroll-edge checks. |
| [llms.txt](https://github.com/prajwalsouza/ResponsiveLint/blob/main/llms.txt) | A short reference for agents. |

## Acknowledgements

ResponsiveLint builds on ideas from ReDeCheck (Walsh, Kapfhammer and McMinn, 2017), which compares a page's layout across widths, and from uilint, OverflowLint, ghost-qa, eva-qa, boxy-layout and Crawljax.

## License

[MIT](https://github.com/prajwalsouza/ResponsiveLint/blob/main/LICENSE)
