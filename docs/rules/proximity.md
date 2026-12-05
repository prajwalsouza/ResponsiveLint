# proximity: Items sit closer to each other than their own parts

## What it finds

Repeated items stacked in a column (a title and a description, a label and its value) where the largest gap inside one item is at least 6 px and the gap between two items is no larger. People group what is close together (Gestalt proximity), so the list reads as the wrong groups. Items with visible edges (a border or background) are skipped: the box groups them.

`measured.inside` and `measured.between` give the two gaps.

## How to fix it

Keep the gap between items larger than any gap inside one, or give each item a visible boundary. See [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md).

## When it is intended

Add `data-rl-ignore="proximity"` to the list.
