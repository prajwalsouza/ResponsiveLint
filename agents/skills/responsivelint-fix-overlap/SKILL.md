---
name: responsivelint-fix-overlap
description: "Use when a ResponsiveLint finding is text-overlap, or when text is drawn on top of other text at some screen widths or after opening something: a navigation over a title, a badge over a label, a toast over a toolbar, a heading running into the next line."
---

# Fix text drawn over other text (text-overlap)

The finding names both texts in `elements`, and `measured.onTop` names the one painted on top, with the
positioning that puts it there (`position: absolute`, `fixed`, `z-index`, `transformed` or normal flow).

## Find the cause

1. Open the page at a width inside `bands`, in the state named in `states`.
2. Look at the element in `measured.onTop`, or the nearest ancestor with a non-static `position`.
3. Match what you see:

| What you see | Cause | Fix |
| --- | --- | --- |
| The top element is `absolute` or `fixed` | It is outside the normal layout, so the text under it does not make room when it wraps | Place it with flex or grid (`display: flex; gap`), or move it beside the text. At narrow widths, put it on its own line |
| Both are in normal flow and a parent has `height` | The parent cannot grow when its text wraps | Replace `height` with `min-height`, or remove it |
| A negative `margin` or a `transform: translate` | One element is pulled onto the other | Remove it at these widths, or use `gap` |
| A toast, tooltip or badge over a toolbar | It is placed on the bar, not next to it | Place it above the bar, offset by the bar's height (measure it; do not guess) |
| `line-height` smaller than 1 with wrapped lines | Lines of the same element run into each other | Use `line-height: 1.2` or more |

## Do not

- Change `z-index`: it only swaps which text is hidden.
- Hide one of the texts at these widths unless it is truly not needed there.

## Check

Run ResponsiveLint again. The finding must be gone in every state it was in, and no `clipped-text` or
`page-overflow` must appear where the element now sits. Guide: [text-overlap](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/text-overlap.md).
