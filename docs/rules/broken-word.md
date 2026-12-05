# broken-word: A word is split across lines

## What it finds

Text that has more lines than words, so at least one word is broken in the middle, for example "Searc" on one line and "h" on the next. The box is narrower than the word.

## Common causes

On the web: a fixed-width box or a squeezed flex item, combined with `overflow-wrap: anywhere` or `word-break: break-all`. In Compose: a label in a fixed-width box or a `Row` that gives it too little room. Compose breaks a word that cannot fit on a line of its own.

## How to fix it

Give the box room for its longest word. On the web use `min-width: min-content`, or let the row wrap. In Compose use `Modifier.widthIn(min = ...)`, or move the label to its own line. For a short label, shorten it or show the icon alone with the label as its accessible name.

## Fix it with an agent

Load the [`responsivelint-fix-cramped-text`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-cramped-text/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="broken-word"` (web) or `Modifier.responsiveLintIgnore("broken-word")` (Compose) to stop this rule there. Long URLs and code are better wrapped with `overflow-wrap: break-word` than ignored.
