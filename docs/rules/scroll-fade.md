# scroll-fade: A scroll fade is wrong

## What it finds

Fades at the edges of scroll boxes: a `mask-image` or `-webkit-mask-image` gradient on the scroller, or a gradient overlay (an element, `::before` or `::after`) at its top, bottom, left or right edge. For each fade, ResponsiveLint scrolls to the start and the end and reports a fade that:

- shows at the start, where there is nothing more
- stays at the end, where there is nothing more
- shows although nothing scrolls
- does not match the background behind it: its solid colour differs from the effective background, for example a white fade on a dark theme

Because it runs at every width and in the text-size and more-items variants, a fade that only breaks at a larger text size or with one item is found there.

The seam check compares colours. It does not read pixels yet. Inset `box-shadow` fades are not detected.

## How to fix it

See [`responsivelint-fix-scroll-edges`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-scroll-edges/SKILL.md).

## When it is intended

Add `data-rl-ignore="scroll-fade"` to the scroller.
