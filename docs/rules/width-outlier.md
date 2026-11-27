# width-outlier: Breaks only in a narrow band of widths

## What it finds

The self-comparison. ResponsiveLint measures each text block at every width of the sweep and compares it with the same block at the three widths on each side. A width is reported when the block has at least twice as many lines as its neighbours, at most half their words per line and no more than two and a half words per line, and when normal widths exist on both sides of the band. A designed breakpoint changes many elements and stays changed, so it is not reported.

## Common causes

A media query that switches one part of a layout before another; a sidebar that appears at a breakpoint and narrows the content column before the content layout adapts.

## How to fix it

Open the page at a width inside the band and at a width just outside it. Look for the neighbour that takes the width (often controls that stop wrapping, or a column that appears) and let it wrap or move below.

## Fix it with an agent

Load the [`responsivelint-fix-cramped-text`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-cramped-text/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="width-outlier"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
