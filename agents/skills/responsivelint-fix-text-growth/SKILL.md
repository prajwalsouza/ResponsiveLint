---
name: responsivelint-fix-text-growth
description: "Use when a ResponsiveLint finding is larger-text, text-spacing or longer-text: a layout that is fine with the page's own text but breaks when the browser text size goes up, when WCAG 1.4.12 text spacing is applied, or when text is translated or longer (pseudo-localisation, the longest sibling's text, a long input value)."
---

# Fix layouts that break when text grows

These findings come from ResponsiveLint's own copy of the page, changed in one way:

- **larger-text:** the browser's default text size raised to 125%, 150% or 200% (WCAG 1.4.4).
- **text-spacing:** line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em and paragraph spacing 2em (WCAG 1.4.12).
- **longer-text:** text grown the way translations grow, or with the longest text a sibling item holds.

Each finding names the problem it causes in `underlying` (text-overlap, clipped-text, page-overflow, …). `variant.amount` says how much growth it took, for example `150%` or `+40%`. Only problems that do not happen with the page's own text are reported.

## How to fix

1. Find what is sized for the current text: a `height`, `width` or `line-height` in px next to text in rem or em; `white-space: nowrap`; a fixed number of grid columns; an absolutely placed element at a px offset.
2. Let it grow: `min-height` instead of `height`, sizes in rem or em, `flex-wrap: wrap`, or a scrolling row for tabs and chips.
3. For the `underlying` rule, also follow its own fix skill (`responsivelint-fix-overlap`, `responsivelint-fix-cramped-text`, `responsivelint-fix-overflow`).
4. Run the check again with the same options, and confirm the finding is gone at the reported amount and that nothing new appears.

Findings graded `info` came from extreme growth (double the usual translation growth, or the longest sibling's text twice). Fix them when it is cheap. Do not hide a `warning` with `data-rl-ignore`.
