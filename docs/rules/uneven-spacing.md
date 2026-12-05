# uneven-spacing: One gap in a list differs from the rest

## What it finds

Four or more siblings of the same structure stacked in a column, where most keep one gap and one gap differs by more than 4 px and half the usual gap. `measured.gap` and `measured.usual` give the numbers.

## How to fix it

Space the items with `gap` on the parent instead of margins on the items. See [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md).

## When it is intended

A deliberate break between groups: add `data-rl-ignore="uneven-spacing"` to the item after it.
