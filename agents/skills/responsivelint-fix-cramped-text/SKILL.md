---
name: responsivelint-fix-cramped-text
description: "Use when a ResponsiveLint finding is squashed-text, broken-word, clipped-text or width-outlier, or when text is squeezed to one word per line or a word is split across lines, cut off by its box, or looks fine at most widths but breaks in a narrow range of widths between breakpoints."
---

# Fix text that is squeezed or cut off

## broken-word: a word split across lines

`measured` has more `lines` than `words`, so the box is narrower than a word. Give the box room for its longest
word (web: `min-width: min-content`; Compose: `Modifier.widthIn(min = ...)`), let the row wrap, or shorten the label.
On the web, replace `overflow-wrap: anywhere` or `word-break: break-all` with `overflow-wrap: break-word`.

## squashed-text: about one word per line

`measured` gives `lines`, `words` and `width`. Something next to the text has taken the row's width.

1. Look at the text's parent: is it `display: flex` or `grid`? Which sibling is wide?
2. Usual causes, in order:
   - The sibling does not wrap: `white-space: nowrap`, `flex-shrink: 0`, or an `auto` grid column full of
     buttons. Let it wrap (`flex-wrap: wrap`) or put it on its own line (`grid-template-columns: 1fr`).
   - Two columns are kept at a width where one fits better: stack them below this width with a media or
     container query.
   - Nothing stops the text from shrinking: `min-width: 12em` on the text, or `flex: 1 1 12em`.

## clipped-text: cut off by its box

`measured` gives `contentWidth` and `boxWidth`, `contentHeight` and `boxHeight`. The larger pair is the
direction of the cut.

- Too tall for the box: remove the fixed `height` or use `min-height`.
- Too wide for the box: remove the fixed `width`, allow wrapping, or use `min-width`.
- Intended cut (one-line labels, tab names): add `text-overflow: ellipsis` and a `title` with the full text.
  ResponsiveLint then reports a note, not a warning.

## width-outlier: breaks only in a narrow band

`measured` is the element inside the band, `expected` the same element at neighbouring widths. The
element is fine on both sides, so look for what changes at the band's edges.

1. Open the page at the first width of the band and at the width just before it. Compare the layout.
2. Usual causes:
   - Two parts switch at different breakpoints (a sidebar appears at 760 px, but the content stacks only
     from 1200 px): make them switch together, or base the content on its own width with a container query
     (`container-type: inline-size` and `@container`).
   - A neighbour stops wrapping inside the band: let it wrap, or stack it there.
   - A fixed size takes over: use `min()`, `max()` or `clamp()`.

## Check

Run ResponsiveLint again over the same widths. Also look at one width on each side of the old band: a fix
for the band must not move the problem next door. Guides: [squashed-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/squashed-text.md),
[clipped-text](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/clipped-text.md), [width-outlier](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/width-outlier.md).
