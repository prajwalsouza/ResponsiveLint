---
name: responsivelint
description: "Use when checking whether a web page's layout holds across screen widths and in states reachable in one click (sidebar collapsed, menu or panel opened, dialog shown), or when a layout breaks on mobile, when resizing, or at one particular width: overlapping text, text cut off, labels squeezed to one word per line, the page scrolling sideways, invisible buttons. Runs ResponsiveLint and reads its findings."
---

# ResponsiveLint

ResponsiveLint opens a page in a real browser, finds states a reader can reach in one click, and sweeps a range of widths in each state. It compares each element with itself at
neighbouring widths, so it finds the band of widths where something breaks, not only problems at fixed sizes.

## Run it

1. Start the project's dev server, or build it to a folder.
2. Install Chromium with `npx playwright install chromium` if it is missing. See the [quick start](https://github.com/prajwalsouza/ResponsiveLint#quick-start) for the matching Playwright version when using `npx` alone.
3. Run `npx responsivelint http://localhost:5173 --json .responsivelint/report.json`
   (or `node bin/responsivelint.mjs …` inside the ResponsiveLint repository). For a folder, pass the folder.
4. For a page behind a hash route, add `--route '#/settings'`. For a quick look, add `--mode quick`.
5. The exit status is 1 when there are errors. `--strict` also fails on warnings.

The command line only runs against local or test hosts unless `--allow-remote` is given. It never types into
fields, submits forms, or follows links to other sites.

## Read a finding

Each finding has `rule`, `severity`, `confidence`, `elements` (a CSS selector in `key` and the visible `text`),
`bands` (width ranges in pixels), `states` (which click led there), `measured` and, for sweep rules, `expected`
(the same element at neighbouring widths), plus `why`, `tries` (the usual causes and fixes, most likely
first), `skill` (the fix skill to load) and `guide`. The terminal report ends with the list of fix skills the
findings need.

Reproduce it before fixing. Each finding has a `replay` recipe: load `replay.url` at `replay.startWidth` with
`replay.storage` in localStorage, click each selector in `replay.actions` in order, then set the width to
`replay.width` and look at the element. Compare with a width just outside the band. With Playwright, that is
`goto`, `click` for each action, then `setViewportSize`.

For a person, `npx responsivelint replay report.json` opens a visible browser that does this for each finding
and outlines the element, with Next and Previous in a bar. Use it to show someone the problem, not inside an
automated loop, because it waits for the window to close.

## Slow or rate-limited apps

If a state that should exist is missing, the panel may open after a delay: raise `--click-wait` (for example
2000). If controls take long to appear, raise `--click-timeout`. If the server limits requests, set `--pace`
to the least gap in milliseconds between page loads and clicks. `--wait` pauses after each load.

## Larger text, longer text, more items

Findings with `pack: "stress"` happen only after ResponsiveLint changed its own copy of the page: a larger text size, WCAG text spacing, longer or translated text, or more list items. `underlying` is the problem, and `variant.amount` is how much change it took. Replay with `responsivelint replay report.json` to see it with that change. Load `responsivelint-fix-text-growth` or `responsivelint-fix-scroll-edges`. A `combined-stress` finding breaks only when the changes in `variant.parts` happen together (for example 150% text and a German translation); each alone is fine. To look for these, run with `--combine smart` (same cost as the default) or `--combine all` (slow).

## Android apps, no device

- For Jetpack Compose or View screens, write a Robolectric test with `@GraphicsMode(GraphicsMode.Mode.NATIVE)` that calls `ResponsiveLint.sweep("Screen", state = "start") { render -> AppTheme(dark = render.theme == Theme.Dark) { Screen(fakeState) } }`. Use one call per state. Keep the test method's body a block, because JUnit 4 test methods must return nothing.
- Run the tests, then `npx responsivelint android build/responsivelint --json report.json`.
- Widths are dp. `fontScales` and `themes` say where a finding happens. `axis: "font"` means it breaks at only one font size. `tries` are Compose fixes. `evidence.screenshot` is the render to look at.
- To silence a rule, use `Modifier.responsiveLintIgnore("rule")`. Add `Modifier.testTag` to the elements a finding names, so keys are readable.

## iPhone and iPad apps

- Add the Swift package (repository root `Package.swift`): `ResponsiveLintIOS` to a UI test target, and `ResponsiveLintHost` to the app with `.responsiveLintHost()` on the root view (SwiftUI) or `ResponsiveLintHost.wrap(root)` (UIKit), so the test can lay the app out at other device sizes.
- In a `@MainActor` UI test: `ResponsiveLint.sweep(XCUIApplication(), screen: "Home", in: self)`. Run it in Debug on a device or simulator with `-resultBundlePath out.xcresult`, then `npx responsivelint ios out.xcresult --json report.json --html report.html`.
- Discovery tries one tap per launch and can focus fields to check the keyboard. Use test data because the name filter can miss actions. Mark excluded controls with `rl-never`. The in-app helper does nothing in Release.
- Sizes are points (`sizes` names the simulated device); `contentSizes` is the Dynamic Type size, where `larger-text` means it breaks only at an accessibility size. `tries` are SwiftUI and UIKit fixes. Silence a rule with `rl-ignore=<rule>` in the element's accessibilityIdentifier.

## Fix it

Load the skill each finding names in `skill.name` (`responsivelint-fix` says which covers which rule), or read the [rule guides](https://github.com/prajwalsouza/ResponsiveLint/tree/main/docs/rules). Fix the layout, then run the check again
and confirm that the finding is gone and no new one appeared. Use `data-rl-ignore="<rule>"` only for a layout
that is intended, never to hide a real problem.

## While developing in the browser

Add `<script src="…/responsivelint.js" data-ui></script>` to a local page. Findings appear once each in the
console, with the element you can hover in DevTools, and `data-ui` outlines them on the page. `data-sweep`
also sweeps widths in a hidden copy of the page, and `data-ui="replay"` steps through the findings one at a
time.
