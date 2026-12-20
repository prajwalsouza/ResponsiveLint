# Checking a website

Start with the [quick start](../README.md#quick-start). This page has the rest: every option, the script for your page, replay, and what the larger-text checks do.

- [Options](#options)
- [Use it in the page](#use-it-in-the-page)
- [Replay a finding](#replay-a-finding)
- [Slow apps and rate limits](#slow-apps-and-rate-limits)
- [Larger text, longer text and more items](#larger-text-longer-text-and-more-items)
- [Padding, alignment and spacing](#padding-alignment-and-spacing)
- [Fixing findings](#fixing-findings)
- [Ignoring and safety](#ignoring-and-safety)
- [Use in CI](#use-in-ci)

## Options

The default website sweep checks widths from 320 to 1920 px in 48 px steps and includes the endpoint. Use `--step 1` to check every whole-pixel width in a range. State discovery checks one click from the starting page.

| Option | What it does |
| --- | --- |
| `--mode quick\|normal\|aggressive` | Quick checks four widths with no extra states. Normal checks up to eight extra states. Aggressive uses 24 px steps and up to 20 extra states. |
| `--only text,overflow` | Runs only the named rules or rule groups. Groups are `text`, `overlap`, `visibility`, `overflow`, `sweep`, `stress`, `scroll`, `spacing`, `icons`, `touch`, `insets`, `alignment`, `tokens` and `contrast`. |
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
| `--icon-tolerance 1` | Minimum tolerance in pixels for icon size. The check allows at least 10% of the median size. Area and stroke weight are checked separately. |

Exit code `0` means no findings met the failure threshold. Code `1` means the report contains errors, or warnings with `--strict`. Code `2` means the command failed to run or received an unknown option.

## Use it in the page

For a website, add this script to a local development page. The URL loads the browser build from npm through jsDelivr.

```html
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.3.1/dist/responsivelint.js" data-ui data-sweep></script>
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
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.3.1/dist/responsivelint.js" data-ui="replay" data-sweep></script>
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.3.1/dist/responsivelint.js" data-ui="replay" data-report="/report.json"></script>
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

A layout can be fine with the page's own text and break as soon as a person raises the text size, a translation runs longer, or the data holds more items. In normal and aggressive mode, after the width sweep, ResponsiveLint changes its own copy of the page (never the reader's) in one way at a time. It sweeps again at up to 10 widths in the starting state and up to 3 discovered states. It reports only problems the page as it is does not have, each at the most believable change that causes it:

| Rule | What changes |
| --- | --- |
| `larger-text` | The browser's default text size is set to 125%, 150% and 200% (WCAG 1.4.4). Text in rem, em or % grows; text in px does not, the same as in a real browser. A width change can mimic the narrower space left by zooming. |
| `text-spacing` | WCAG 1.4.12: line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em and paragraph spacing 2em. |
| `longer-text` | Real translations first, when the page links same-origin `hreflang` alternates or answers `Accept-Language` (up to two matches in this order by default — German, Finnish, Dutch, Russian, French, Polish and Greek. Without alternate links it tries the first three languages by header). Then pseudo-translation: accented, bracketed text grown by length (up to 5 characters +200%, 6–10 +100%, 11–20 +80%, 21–70 +40%, longer +30%). Text marked `translate="no"`, code, `kbd`, `pre`, `time`, numbers, dates and `aria-hidden` text keep their words. Then each list item gets the longest text any sibling holds, and fields are filled to their `maxlength`. Doubled growth is graded as a note. |
| `more-items` | Every list gets 0, 1, 3, 50 and 500 items, cloned from its real ones. Lists are found by role and tag, and by three or more siblings with the same structure. 0-item findings are notes, because your app may show its own empty state. |

Each finding names the problem it causes in `underlying` (for example `text-overlap` or `clipped-text`) and how much it took in `variant.amount` (`150%`, `+40%`, `German`, `50 items`). Command-line replay applies the change. Use `--no-stress` to turn it off, `--text-sizes 125,150,200`, `--locales de,fi` and `--stress-states 3` to tune it, or `data-rl-ignore="longer-text"` (and so on) on an element.

### Combining changes

Real use stacks changes: a larger text size and a German translation, or text spacing and a long list. By default the sweep changes one thing at a time. `--combine` chooses how changes are combined:

| Mode | What it renders | Cost |
| --- | --- | --- |
| `one` (default) | Each change on its own, at up to 10 widths in each state. | about 13 changes × 10 widths × states |
| `pairs` | A covering set: every pair of levels (a width and a text size, a text size and a translation, a state and a list size) appears together at least once. | a few dozen renders per state |
| `all` | Every combination of width, state, text size, spacing, longer text and list size. | thousands of renders: slow |
| `smart` | Screens each change on its own at a few widths, then spends a budget (`--budget`, by default what `one` takes) where problems are likely. | your budget |

How `smart` decides what to render next:

- **Each change has a belief** (a Beta distribution): how often renders with it showed a problem the page without changes does not have. Most changes break nothing, so the belief starts low. A combination is worth trying when at least one of its changes has broken something. Each round draws from the beliefs (Thompson sampling), so a change that looked harmless still gets an occasional try.
- **How full each box is.** ResponsiveLint measures how much of each clipping box its text fills. Text growth multiplies, so a label 77% full at 150% text and 71% full with pseudo-text is predicted to overflow with both, even though neither breaks it alone.
- **Stress rarely fixes a layout.** A combination that a rendered one already pushes harder than, at the same width and state, is skipped: this assumes that easing a change will not introduce a new problem.
- **Milder triggers.** A problem seen at 200% text may already happen at 125%. Points more believable than a problem's mildest trigger so far are worth a try, weighted by how likely the problem is to show there.

A problem that only a combination causes is reported as `combined-stress` ("Breaks only when changes combine"), naming every change, with the full list in `replay.variant.parts`. Command-line replay applies those changes. In-page replay only repeats the clicks and width. A problem that one change alone causes is reported under that change, as before.

The smaller checks can miss combinations. Even when `smart` finds a problem, it can miss the smallest change that triggers it.

Compare the modes on your own app with `scripts/bench-combine.mjs` (`--pool` writes a file only with stress enabled and `--combine pairs`, `all` or `smart`. The default `one` mode writes no pool. `responsivelint android <dir> --compare-modes` does it for Android, where the Kotlin sweep already renders every combination).

The checks for lists and scroll edges also run at each sampled width: a row of items that neither wraps nor scrolls (`list-overflow`), and a scroll fade that shows at the start, stays at the end, shows when nothing scrolls, or does not match the background behind it (`scroll-fade`). They also catch a last item that cannot be scrolled clear of a fade or a sticky bar (`last-item-covered`).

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

On the web, every finding suggests what to try, in order of what was measured, and links a fix skill for coding agents. `--fix suggest` goes further: for each finding it tries fix recipes (for example `height` → `min-height`, or letting a row wrap). It verifies each one by editing the page's own CSS rule in ResponsiveLint's copy of the page and checking again with and without the stress change. Then it writes the fixes that pass as patches, with before and after screenshots. `--fix approve` applies the patches you approve; `--fix auto` applies them all to a clean git tree. The fixer is off by default and is a separate module that loads only with `--fix`. See [docs/fix.md](fix.md).

## Ignoring and safety

Use `data-rl-ignore="rule-name"` on an element or its container for an intentional layout. Use `data-rl-ignore` without a value to suppress all rules there. Add `data-rl-never` to a control or its container to keep the command from clicking it.

The website command accepts local and test hosts by default. Use `--allow-remote` to check another host. During a check it blocks POST, PUT, PATCH and DELETE requests and navigation to other sites. It dismisses dialogs, skips form submit controls, avoids typing into fields and skips controls with names that suggest actions such as deleting, paying or sending. These checks are guesses. A click handler can still submit a form. Use test data.

## Use in CI

This continuous integration (CI) workflow for GitHub Actions assumes `npm run dev` starts your site on port 5173. The report uploads even when layout findings fail the job.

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
          npx --yes responsivelint@0.3.1 http://localhost:5173 --html report.html
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: responsivelint-report
          path: report.html
```
