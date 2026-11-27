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

## Fix it

Load the skill each finding names in `skill.name` (`responsivelint-fix` says which covers which rule), or read the [rule guides](https://github.com/prajwalsouza/ResponsiveLint/tree/main/docs/rules). Fix the layout, then run the check again
and confirm that the finding is gone and no new one appeared. Use `data-rl-ignore="<rule>"` only for a layout
that is intended, never to hide a real problem.

## While developing in the browser

Add `<script src="…/responsivelint.js" data-ui></script>` to a local page. Findings appear once each in the
console, with the element you can hover in DevTools, and `data-ui` outlines them on the page. `data-sweep`
also sweeps widths in a hidden copy of the page, and `data-ui="replay"` steps through the findings one at a
time.
