# last-item-covered: The last item stays under a fade or bar

## What it finds

Scrolled to the end, the last item of a list is still at least 40% covered by a scroll fade or by a fixed or sticky bar at the bottom of the screen.

## How to fix it

Add `padding-bottom` or `scroll-padding-bottom` as tall as the fade or bar, or hide the fade at the end. See [`responsivelint-fix-scroll-edges`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-scroll-edges/SKILL.md).

## When it is intended

Add `data-rl-ignore="last-item-covered"`.
