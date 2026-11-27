---
name: responsivelint-fix-controls
description: "Use when a ResponsiveLint finding is hidden-control or disappears-in-band, or when a button, link or tab is invisible until hovered, cannot be found on touch screens or by keyboard, or goes missing at some window widths (for example between the desktop menu and the mobile menu)."
---

# Fix controls that are invisible or go missing

## hidden-control: clickable but fully transparent

`measured.opacity` is 0 (or nearly) while the control is laid out, clickable and focusable. Often it only
appears on `:hover` of a parent, which touch screens and keyboards never trigger.

- If people need it: show it at rest. It can be quieter (lower contrast, smaller) and stronger on hover.
- If it should stay hidden until something happens: hide it properly with `display: none`,
  `visibility: hidden` or the `hidden` attribute until then, so it also leaves the tab order.
- Either way, show it on `:focus-visible` and on the parent's `:focus-within`, so keyboard users find it.

## disappears-in-band: missing in a narrow band of widths

The control is visible at the widths on both sides but not inside `bands`. Usually one rule hides the
desktop control and another shows the mobile one, and they do not meet.

1. Find the media or container queries that hide and show this control and its replacement. Search the
   styles for the band's edge widths, and `display: none` on the control.
2. Usual causes:
   - Two queries use different numbers (hide below 800 px, show the menu button below 760 px): use one
     number, or one query for both.
   - `max-width: 768px` and `min-width: 768px` overlap or leave a gap at one pixel: use 767/768, or range
     syntax (`@media (width < 768px)`).
   - The control is pushed out of a row that does not wrap and is clipped: let the row wrap.

## Check

Run ResponsiveLint again; also check that the control is reachable with Tab and shows a focus ring.
Guides: [hidden-control](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/hidden-control.md), [disappears-in-band](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/disappears-in-band.md).
