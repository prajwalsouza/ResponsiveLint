# page-overflow: The page scrolls sideways

## What it finds

The document is wider than the viewport, so the whole page can be dragged sideways. The finding names the outermost elements that stick out past the right edge and are not inside a scrolling or clipping container.

## Common causes

A fixed `width` in pixels, a table or code block without a scrolling wrapper, a row of controls with `white-space: nowrap`, an image without `max-width: 100%`.

## How to fix it

Fix the named element: use `max-width: 100%`, let its content wrap, or wrap wide tables and code in a container with `overflow-x: auto`. Do not hide the problem with `overflow-x: hidden` on `body`, which also hides the content.

## Fix it with an agent

Load the [`responsivelint-fix-overflow`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-overflow/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="page-overflow"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
