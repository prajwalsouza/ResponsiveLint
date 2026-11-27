# squashed-text: Text squeezed to about one word per line

## What it finds

A text block of at least three words that wraps onto about one line per word. A neighbour has taken almost all of the row's width.

## Common causes

A grid row with `minmax(0, 1fr) auto` where the `auto` column holds controls that do not wrap; a flex row where a sibling has `flex-shrink: 0` or `white-space: nowrap`.

## How to fix it

Let the wide neighbour wrap onto its own line: switch the row to `grid-template-columns: 1fr` when the controls are many, or add `flex-wrap: wrap`. Giving the text a `min-width` (for example `12em`) also stops the squeeze.

## Fix it with an agent

Load the [`responsivelint-fix-cramped-text`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-cramped-text/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="squashed-text"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
