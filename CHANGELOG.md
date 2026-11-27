# Changelog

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
