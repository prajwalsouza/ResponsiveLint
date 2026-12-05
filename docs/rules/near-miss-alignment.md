# near-miss-alignment: Almost aligned

## What it finds

Siblings stacked in a column, where two or more share a left edge and one misses it by 1.5 to 4 px. The edge is the box's when its edges can be seen, otherwise the text's. Centred and right-aligned text is skipped. `elements[1]` is on the shared line; `measured.off` is the offset.

A gap of a few pixels is too small to look deliberate and large enough to be seen: designers call it a near miss. It is reported only where it appears with the width or a stress change; an offset the page has at every width is taken as its design.

## How to fix it

See [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md): usually one sibling's padding, border or margin changes at this width.

## When it is intended

Add `data-rl-ignore="near-miss-alignment"`.
