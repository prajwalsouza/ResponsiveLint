---
name: responsivelint-fix-spacing
description: "Use when a ResponsiveLint finding is text-past-padding, off-center-text, near-miss-alignment, uneven-spacing or proximity: text that crowds or crosses the edge of its box, a label off centre in its button, an edge a few pixels off the line its siblings share, one gap in a list that differs from the rest, or items closer to each other than their own parts; also off-scale-spacing, a gap that is not one of the declared spacing tokens, and inconsistent-pair-gap, an icon → label, checkbox → text, avatar → name or value → chevron gap that differs from the same kind of pair elsewhere."
---

# Fix padding, alignment and spacing

These rules measure the page against its own structure: the padding its CSS gives, the left edge several siblings share, the gap most items in a list keep. A finding at every width is a note (likely the design); one that appears only at some widths, or only with larger or longer text, is a warning. `measured.how` says what was measured, in pixels.

## text-past-padding

`measured.side` is the side, `measured.inset` how far the text is from that edge, `measured.padding` the padding the CSS gives. A negative inset means the text crosses the edge.

- The box has a fixed `width` or `height`, or its text `white-space: nowrap`: use `min-width` or `min-height`, or let the text wrap.
- Padding in px around text in rem or em: set the padding in em, so it grows with the text size.
- A negative margin, `text-indent` or transform pulls the text out: remove it at these widths.

## off-center-text

A one-line label sits off the vertical centre of its box (`measured.top` and `measured.bottom`). Centre it with `display: inline-flex; align-items: center`, or use equal vertical padding instead of a fixed height with a different line-height.

## near-miss-alignment

The element's left edge is 1.5–4 px off the edge two or more siblings share (`elements[1]` is on the line). Usually one sibling has its own padding, border or margin at this width. Use the same spacing token for all of them, or draw the border inside (`box-shadow: inset`).

## uneven-spacing

One gap in a run of items of the same kind differs from the usual gap (`measured.gap` vs `measured.usual`). Space the items with `gap` on the parent rather than margins on items, and look for a first- or last-child margin, a modifier class or an element inserted at this width.

## proximity

The parts of one item are further apart (`measured.inside`) than two items are (`measured.between`), so the list reads as the wrong groups. Keep the gap between items larger than any gap inside one, or give each item a visible boundary (a divider, background or border).

## inconsistent-pair-gap

Pairs of one kind (`group.name`: `icon → text`, `checkbox → text`, `avatar → text`, `text → chevron`) should share one visible gap, ink to ink, across every screen. `measured.gap` is this pair's, `measured.usualGap` the one most pairs use, and `measured.usedBy` says how many and on how many screens.

- Rows build their own HStack with different `spacing:`, or one adds `.padding` to the icon: make one row view or `LabelStyle` and use it everywhere.
- Icons sit in frames of different widths (an SF Symbol's natural width varies), so equal spacing gives different visible gaps: give every icon of that role the same `.frame(width:)`.
- Fix the outlier, not the majority, unless the design says otherwise.

## off-scale-spacing

The gap between two neighbours (`measured.axis` is `vertical` or `horizontal`) is `measured.gap`, and the nearest token on the scale is `measured.nearest`; `measured.scale` lists the scale. The gap is measured from the nearest edge above (or to the left), so an icon centred beside tall text is judged by its row. With no declared scale the report uses the built-in scale and marks these as notes; with `sweep.spacingScale` or `--spacing-scale` they are warnings.

- A literal number (`spacing: 13`, `.padding(10)`, `margin: 13px`): use the nearest token.
- A default spacing (SwiftUI stacks without `spacing:`, which varies with content) or two paddings adding up: set the spacing explicitly with one token.
- If the design really uses the value, add it to the scale instead.

After fixing, run the check again at the reported widths and text sizes, and confirm the finding is gone.
