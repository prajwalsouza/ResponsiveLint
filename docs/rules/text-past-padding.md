# text-past-padding: Text runs into its padding or past its edge

## What it finds

Text in a box whose edges can be seen (a background, border or shadow) that has left its padding: it sits less than a third of the padding from the edge, touches an edge drawn by a border (a box with no padding, such as a circle around initials), or runs past the edge. `measured.side`, `measured.inset` and `measured.padding` give the numbers; `measured.how` says it in words. Only boxes with no visible box inside them are checked, so a badge placed over a card's corner on purpose does not count. Boxes that clip their text are left to `clipped-text`.

Like the other spacing rules, it reports what changes with the width or a stress change. Text that runs past the edge is reported even when it does so at every width.

## How to fix it

See [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md): usually a fixed width or height, or `white-space: nowrap`, at a size where the text needs more room.

## When it is intended

Add `data-rl-ignore="text-past-padding"` to the box.
