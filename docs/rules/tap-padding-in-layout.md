# tap-padding-in-layout: A tap target's padding adds visible space to the layout

## What it finds

A glyph-only button whose hit area (its frame) is larger than the glyph it draws, where that extra space takes part in the layout: the frames sit side by side, so the visible gap between the glyph and its neighbour is the declared gap between the frames plus the padding on both sides. Reported when that adds at least 4 pt, once per row of controls. Hit areas that overlap the gaps (the layout follows the glyphs) are not reported. iOS for now.

## Common causes

A `.frame(width: 44, height: 44)` or `.padding` inside the button label to meet the 44 pt minimum, in an `HStack(spacing:)` meant for the glyphs.

## How to fix it

Keep the laid-out box the size of the glyph and extend only the hit area: `.padding(12).contentShape(Rectangle()).padding(-12)` inside the label, or `contentShape(Rectangle().inset(by: -12))`; in UIKit override `point(inside:with:)`. Then set the stack spacing to the gap you want to see.

## Fix it with an agent

Load the [`responsivelint-fix-touch`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-touch/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes.

## When it is intended

Add `rl-ignore=tap-padding-in-layout` to the element's `accessibilityIdentifier`, after its own id.
