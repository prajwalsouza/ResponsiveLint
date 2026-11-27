# clipped-text: Text cut off by its box

## What it finds

A box with `overflow: hidden` or `clip` is smaller than its content and holds text, so part of the text is never shown. Boxes with `text-overflow: ellipsis` are reported as notes, because the cut is visible to the reader, and line clamping is treated as deliberate.

## Common causes

A fixed `width` or `height` on a label, badge or button; `white-space: nowrap` inside a narrow box.

## How to fix it

Let the box grow with its content, allow wrapping, or, if the cut is intended, add `text-overflow: ellipsis` and put the full text in a `title` or an accessible name.

## Fix it with an agent

Load the [`responsivelint-fix-cramped-text`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-cramped-text/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="clipped-text"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
