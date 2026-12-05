---
name: responsivelint-fix-spacing
description: "Use when a ResponsiveLint finding is text-past-padding, off-center-text, near-miss-alignment, uneven-spacing or proximity: text that crowds or crosses the edge of its box, a label off centre in its button, an edge a few pixels off the line its siblings share, one gap in a list that differs from the rest, or items closer to each other than their own parts."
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

After fixing, run the check again at the reported widths and text sizes, and confirm the finding is gone.
