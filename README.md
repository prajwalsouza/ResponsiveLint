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

If you are running ResponsiveLint via `npx` without installing it in your project, use the Playwright version that matches ResponsiveLint 0.2.0.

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
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.2.0/dist/responsivelint.js" data-ui data-sweep></script>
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
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.2.0/dist/responsivelint.js" data-ui="replay" data-sweep></script>
<script src="https://cdn.jsdelivr.net/npm/responsivelint@0.2.0/dist/responsivelint.js" data-ui="replay" data-report="/report.json"></script>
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

## What it checks

- [text-overlap](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/text-overlap.md) finds visible text drawn over other text.
- [squashed-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/squashed-text.md) finds text squeezed to about one word per line.
- [clipped-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/clipped-text.md) finds text partly hidden by its box.
- [page-overflow](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/page-overflow.md) names the element that makes the page scroll sideways.
- [hidden-control](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/hidden-control.md) finds clickable controls that are fully transparent at rest.
- [width-outlier](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/width-outlier.md) finds elements that break only in a narrow range of widths.
- [disappears-in-band](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/disappears-in-band.md) finds controls that disappear only in a narrow range of widths.

## Options

The default sweep checks widths from 320 to 1920 px in 48 px steps and includes the endpoint. Use `--step 1` to check every whole-pixel width in a range. State discovery checks one click from the starting page.

| Option | What it does |
| --- | --- |
| `--mode quick\|normal\|aggressive` | Quick checks four widths with no extra states. Normal checks up to eight extra states. Aggressive uses 24 px steps and up to 20 extra states. |
| `--only text,overflow` | Runs only the named rules or rule groups. Groups are `text`, `overlap`, `visibility`, `overflow` and `sweep`. |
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
          npx --yes responsivelint@0.2.0 http://localhost:5173 --html report.html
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
| [src/core/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/core) | Page measurements, rules, the replay recipe, the highlighter and the replay bar. |
| [src/cli/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/cli) | The browser runner, the command-line replay and report writers. |
| [src/browser/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/src/browser) | The script tag entry point, page overlay and in-page replay. |
| [CHANGELOG.md](https://github.com/prajwalsouza/ResponsiveLint/blob/main/CHANGELOG.md) | What changed in each release. |
| [docs/rules/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/docs/rules) | A guide for each rule. |
| [agents/skills/](https://github.com/prajwalsouza/ResponsiveLint/tree/main/agents/skills) | Agent Skills: running a check, and one fix skill per group of rules. |
| [llms.txt](https://github.com/prajwalsouza/ResponsiveLint/blob/main/llms.txt) | A short reference for agents. |

## Acknowledgements

ResponsiveLint builds on ideas from ReDeCheck (Walsh, Kapfhammer and McMinn, 2017), which compares a page's layout across widths, and from uilint, OverflowLint, ghost-qa, eva-qa, boxy-layout and Crawljax.

## License

[MIT](https://github.com/prajwalsouza/ResponsiveLint/blob/main/LICENSE)
