# off-center-text: A one-line label is off centre in its box

## What it finds

A single line of text in a button, chip or tab (a box with visible edges, at most three lines tall) whose space above and below differs by more than 3 px and a quarter of the total. `measured.top` and `measured.bottom` give the space. It is a note: fonts differ in where their letters sit, so small offsets are normal; what matters is that it appears only at some widths or text sizes.

## How to fix it

Centre with `display: inline-flex; align-items: center`, or use equal vertical padding instead of a fixed height. See [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md).

## When it is intended

Add `data-rl-ignore="off-center-text"`.
