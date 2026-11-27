# text-overlap: Text covers other text

## What it finds

Two pieces of visible text are drawn in the same place. ResponsiveLint reads the line boxes of each element's own text, cuts them to what their scrolling or clipping ancestors let show, and reports two elements whose lines cover a quarter or more of the smaller one. It ignores an element inside the other, and a pinned (fixed or sticky) element over scrolling content, because that depends on the scroll position rather than the layout.

## Common causes

An absolutely positioned element placed over text that wraps at narrow widths; a fixed height that stops a box from growing when its text wraps; a toast or tooltip placed over a toolbar.

## How to fix it

Let the content take its own space. Replace `position: absolute` with flex or grid placement, remove the fixed `height`, or move the overlay so it does not sit on the text. For a temporary message, place it above the toolbar rather than on it.

## Fix it with an agent

Load the [`responsivelint-fix-overlap`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-overlap/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="text-overlap"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
