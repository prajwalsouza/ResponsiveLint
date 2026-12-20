# icon-size-inconsistency: An icon does not match the size or weight of its group

## What it finds

Icons that belong together are compared with each other: side by side in one row, toolbar or group (icons on one line in identical frames, such as one 48 × 48 button component, are one toolbar even with a spacer between them), or repeated in the same role across a screen (the chevron of every row). A group needs at least three icons and a clear majority. Reported, with the group named in `group.name` and the kind in `measured.kind`:

- `size`: the icon's visual size, the larger side of its glyph box (`max(w, h)`), differs from the size most of the group share by more than 1 unit (`--icon-tolerance`) or 10 %, whichever is larger. Comparing the larger side lets a wide `#`, a round `@` and a tall microphone of one optical size agree.
- `mass`: of one visual size, its glyph box covers more than twice or less than half the group's area.
- `weight`: of one size, on glyphs of 16 units or more, its strokes are at least half again as thick or thin as the group's, by a whole unit or more. Strokes read from pixels are estimates, so this bar is deliberately high; the reading is always given in `measured.stroke`.

The glyph box is what is drawn: on iOS the ink of the icon (images too, not their frame), read from the screenshot, and through a tinted circle or pill behind a glyph-only button; an inline SVG's box on the web; Compose and View icon boxes on Android (no weight). Units are the platform's (`measured.unit`: pt, dp or px).

## Common causes

One icon sized on its own (another font size, frame, `Modifier.size` or viewBox); an icon from another set or weight; artwork with different padding inside its box. The motivating case: a microphone drawn larger than the #, @ and + beside it in a composer.

## How to fix it

Give every icon in the group the same glyph box and weight, ideally from one token or shared style. Where glyphs of one size still look different (a microphone is taller than a plus), put them in the same fixed frame and adjust the odd one optically.

## Fix it with an agent

Load the [`responsivelint-fix-icons`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-icons/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=icon-size-inconsistency` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=icon-size-inconsistency")`. On the web use `data-rl-ignore="icon-size-inconsistency"`; in Compose, `Modifier.responsiveLintIgnore("icon-size-inconsistency")`.
