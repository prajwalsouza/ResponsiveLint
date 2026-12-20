# inconsistent-pair-gap: The same kind of pair uses different gaps

## What it finds

Pairs of a text and the element beside it are sorted by kind: icon → text, checkbox → text, avatar → text and text → chevron (a value and its disclosure chevron). Within each kind, the visible gap (ink to ink: the drawn glyph to the first letter, not frame to frame) should be the same everywhere, within 1 pt (`--pair-tolerance`). The gap most pairs use, across every screen in the run, is the usual gap; a pair that differs is reported with the usual gap and how many pairs use it, on how many screens. A kind needs at least three pairs and a clear majority. iOS for now.

## Common causes

Rows that set their own spacing; icons in frames of different sizes, so equal spacing gives unequal visible gaps; a default spacing mixed with explicit ones.

## How to fix it

Take the gap from one token used by every row of that kind (a shared row view, a LabelStyle), and give the icons one frame size.

## Fix it with an agent

Load the [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes.

## When it is intended

Add `rl-ignore=inconsistent-pair-gap` to the element's `accessibilityIdentifier`, after its own id.
