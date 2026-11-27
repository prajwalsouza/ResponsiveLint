---
name: responsivelint-fix-overflow
description: "Use when a ResponsiveLint finding is page-overflow, or when a page scrolls sideways or can be dragged left and right on a phone or narrow window, or shows a horizontal scrollbar."
---

# Fix a page that scrolls sideways (page-overflow)

The finding names the element that reaches furthest past the right edge, and `measured` gives the page
width, the viewport and by how many pixels it overflows.

## Find the cause

Open the page at the narrowest width in `bands`. The named element is the widest culprit; its parent or a
child may be the real cause, so check its computed `width`, `min-width` and `white-space` and its children's.

| Cause | Fix |
| --- | --- |
| A fixed width in pixels (`width: 600px`, `min-width`) | `max-width: 100%`, or a width in `%`, `fr` or `min(600px, 100%)` |
| A row of buttons or tabs that does not wrap | `flex-wrap: wrap`, or a grid with `repeat(auto-fit, minmax(8em, 1fr))` |
| A long word, URL or code line | `overflow-wrap: anywhere` on the text |
| A wide table or code block | Wrap it in a box with `overflow-x: auto`, so only that box scrolls |
| An image, video or canvas | `max-width: 100%; height: auto` |
| `100vw` with a scrollbar, or a negative margin | Use `100%`, or remove the margin at these widths |
| A grid track that cannot shrink (`1fr` with long content) | `minmax(0, 1fr)`, and `min-width: 0` on flex children |

## Do not

Set `overflow-x: hidden` on `body` or `html`. It cuts content off instead of fitting it, and breaks
`position: sticky`.

## Check

Run ResponsiveLint again from 320 px. Guide: [page-overflow](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/page-overflow.md).
