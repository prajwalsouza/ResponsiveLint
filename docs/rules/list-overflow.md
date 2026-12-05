# list-overflow: A row of items neither wraps nor scrolls

## What it finds

A horizontal list (tabs, chips, toolbar buttons) whose items run past the edge of their row or the screen, while the row neither wraps nor scrolls. Some items cannot be seen or reached.

## How to fix it

Add `flex-wrap: wrap`, or `overflow-x: auto` with a visible cue, or move extra items into a "More" menu. See [`responsivelint-fix-scroll-edges`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-scroll-edges/SKILL.md).

## When it is intended

Add `data-rl-ignore="list-overflow"`.
