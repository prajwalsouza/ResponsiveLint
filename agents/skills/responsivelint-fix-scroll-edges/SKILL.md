---
name: responsivelint-fix-scroll-edges
description: "Use when a ResponsiveLint finding is more-items, list-overflow, empty-list, scroll-fade or last-item-covered: a list that breaks with more or fewer items, a row of tabs or chips that neither wraps nor scrolls, a scroll fade that shows where there is nothing more or does not match the background, or a last item stuck under a fade or a sticky bar."
---

# Fix lists, scroll fades and scroll edges

ResponsiveLint finds lists by their roles and tags (`ul`, `ol`, `table`, `role=list`, `tablist`, `listbox` and so on), and by behaviour: three or more siblings with the same structure and about the same size. It never uses class names.

## more-items: breaks with more items

In its own copy of the page, ResponsiveLint gave every list 0, 1, 3, 50 or 500 items by cloning real ones. `variant.amount` is the count where the problem first appears, and `underlying` is the problem itself.

- A box around a list has a fixed `height`: use `max-height` with `overflow-y: auto`, or let it grow.
- A row of items cannot take more: let it wrap, scroll sideways, or move extra items into a "More" menu.
- With 0 items there is a blank area (`empty-list`): show an empty state. This is a note, because your app may already show one from its own data. Check with real empty data first.

## list-overflow: a row that neither wraps nor scrolls

Add `flex-wrap: wrap`, or `overflow-x: auto` with a visible cue that the row scrolls. If labels must stay on one line, move extra items into a menu below a width.

## scroll-fade

`measured.problem` says what is wrong, and `measured.edge` says which edge:

- **"shows at the start" or "stays at the end":** show the fade only when the box can scroll further that way. Toggle it from the scroll position, or use a scroll-driven animation (`animation-timeline: scroll()`).
- **"shows although nothing scrolls":** hide it when the content fits.
- **"does not match the background":** the fade's solid colour (`measured.fadeColour`) is not the background behind it (`measured.background`). Use the same theme variable as the background, or fade the content with `mask-image` instead of painting a colour over it.

## last-item-covered

Scrolled to the end, the last item is still under the fade or a sticky bar. Add `padding-bottom` (or `scroll-padding-bottom`) at least as tall as the fade or bar, or hide the fade at the end.

After fixing, run the check again and confirm the finding is gone at the reported count, width and text size.
