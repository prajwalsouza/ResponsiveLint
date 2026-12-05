# Changelog

## 0.3.0

### Added

- Padding, alignment and spacing rules (pack `spacing`): `text-past-padding`, `off-center-text`, `near-miss-alignment`, `uneven-spacing` and `proximity`. They measure the page against its own structure (the padding its CSS gives, the edge its siblings share, the gap its items keep) and report what breaks with the width or a stress change; what the page has at every width is its design and is not reported. Snapshots gain `boxes`; the Compose reader writes them too. Fix skill `responsivelint-fix-spacing`.

- Android, no-device mode. A Kotlin test library (`android/responsivelint-android`) renders real Jetpack Compose and View screens in Robolectric with native graphics. It sweeps widths, font scales, and light and dark themes, and writes one snapshot and screenshot per render. No emulator or device is needed.
- `responsivelint android <snapshots-dir>` reports on those snapshots with the web's rules. Font scale is a second sweep axis for the self-comparison. Fixes are written for Compose. An ellipsis that appears only at larger font scales is a warning. The HTML report shows each finding outlined on its render.
- `Modifier.responsiveLintIgnore(...)` silences rules in Compose.
- `docs/snapshot-format.md` describes the platform-neutral snapshot that the rules read.
- Stress sweep, on in normal and aggressive mode. It reports what breaks only at a larger browser text size (`larger-text`, 125/150/200% through `Page.setFontSizes`) and with WCAG 1.4.12 spacing (`text-spacing`). It also covers longer text (`longer-text`): real hreflang or Accept-Language pages, pseudo-translation grown by length, the longest sibling's text, and filled fields. And it covers 0, 1, 3, 50 or 500 list items (`more-items`). Findings give `underlying` and `variant.amount`, and replay repeats the variant. New options: `--no-stress`, `--text-sizes`, `--locales`, `--stress-states`.
- List detection by role, tag and repeated sibling structure. New rules: `list-overflow`, `scroll-fade`, `last-item-covered`, `empty-list`.
- `broken-word`: a word split across lines.
- clipped-text covers text spilling out of a fixed-height visible box, small scroll boxes with hidden scrollbars, `contain: paint`, `clip-path` and line clamps (notes). It says whether text is cut vertically or horizontally.
- Android: `Sweep.locales` (en-XA and ar-XB pseudo-locales) and `Sweep.itemCounts`.
- Fix skills `responsivelint-fix-text-growth` and `responsivelint-fix-scroll-edges`.
- `--combine one|pairs|all|smart` combines stress changes. `one` (each change alone) stays the default. `pairs` renders a covering set where every pair of levels appears together. `all` renders every combination. `smart` screens each change alone, then spends `--budget` renders using a Beta belief per change (Thompson sampling), how full each clipping box is (text growth multiplies, so it predicts combinations), dominance pruning and a search for milder triggers. New rule `combined-stress` for problems only a combination causes. `--pool` saves every rendered combination; `scripts/bench-combine.mjs` and `responsivelint android <dir> --compare-modes` compare the modes against the full set.

- `--fix suggest|approve|auto`: a separate fixer module (`responsivelint/fix`), loaded only when asked. It tries web recipes (`height` → `min-height`, wrap a flex row, `width` → `max-width`, let a `nowrap` neighbour wrap, keep words whole). Each is verified by editing the winning CSS rule in ResponsiveLint's own copy of the page and checking the finding's widths again, with and without its stress change, and checking that no text escapes its box. Verified fixes are written as patches against the source file, with before and after screenshots. Approve mode applies only the approved patches (interactive or `--approvals`); auto mode needs a clean git tree. Backups are always written, and nothing is committed. See `docs/fix.md`.
- Clipped-text suggestions quote what was measured ("the box is 26.5 dp tall and its text needs 97 dp"). broken-word quotes the real split ("Tod" / "ay") on the web and Android.
- The highlight label stays inside the window and is placed where it covers the least page text.



### Fixed

- Text inside a closed `<details>` (other than its summary) is no longer measured. Chrome gives it line boxes but does not paint it, and the command line skipped the visibility check while revealing `content-visibility: auto` sections, so it was reported as overlapping the rows below it.

### Changed

- clipped-text measures the text itself, not `scrollWidth`, so an image that overflows a box, or text that only reaches into the padding, no longer counts. A scroll box with a scrollbar is no longer reported.
- squashed-text needs the text's lines to be narrower than 45% of the window, so long words that each fill a wide line are not reported.
- page-overflow names the text that spills past the edge when no box does.
- The point rules moved from `src/core/measure.js` into the pure `src/core/rules.js` (`pointFindings`). The web adapter (`webSnapshot`) reads the page into a snapshot first. Web findings are unchanged; the planted fixture report is identical.

## 0.2.0

### Added

- Guided replay from the command line. `responsivelint <url> --replay` checks the page and then steps through the findings in a visible browser. `responsivelint replay report.json [base-url]` replays a saved JSON report. A bar shows Previous, "n of N", Next and close, with the finding's title, where it happens, the first thing to try and its fix skill. Next and Previous reach Node through `page.exposeFunction`. The safety rules of the check apply.
- Guided replay in the page. `data-ui="replay"`, the Replay button in the `data-ui` panel, or `ResponsiveLint.replay(findings)` shows each finding in a visible same-origin frame at the finding's width. `data-report="report.json"` replays a command-line report.
- Every step of a replay starts from zero: a fresh load at 1280 px with the report's storage, the clicks that reach the state, then the finding's width.
- A shared highlighter outlines the element and points at it with the finding's own label, for example "Text covers other text · 720 px". It adds no other words to the page.
- Timing options with the same names on the command line and in the script tag: `--wait`/`data-wait`, `--click-wait`/`data-click-wait`, `--click-timeout`/`data-click-timeout` and `--pace`/`data-pace`. After each click, ResponsiveLint waits for pending requests to finish (up to 5 s), then for fonts and animations, then for the click wait. State discovery, the sweep and the replay all use them.
- The report keeps the recipe. Each state lists its clicks in `actions`, the report records `timing`, and every finding has `replay: {url, route, storage, width, height, startWidth, state, label, actions}`. `width` is a checked width inside the finding's first band.

### Changed

- Each page load during a check clears localStorage and sessionStorage left by earlier clicks before it applies `--storage` again, so every state starts from the same point as its replay.
- A control in a recorded click path must be visible within `--click-timeout` before it is clicked.
- `--wait 0` now means no pause after load. It used to fall back to 300 ms.

### Fixed

- A page that reloads itself when the width crosses a breakpoint (`location.reload()` in a resize handler) no longer stops the check with "createTreeWalker … parameter 1 is not of type 'Node'". The sweep and the replay wait for the new load, open the state again at that width and say so. A navigation that such a reload aborts is tried once more.

## 0.1.0

- First release: width sweep with self-comparison, one-click state discovery, seven rules, the script tag with `data-ui` and `data-sweep`, JSON and HTML reports, and fix skills for agents.
