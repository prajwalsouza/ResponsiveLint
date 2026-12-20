---
name: responsivelint-fix
description: "Use when fixing ResponsiveLint findings, or any layout bug where text overlaps, is cut off or squeezed to one word per line, the page scrolls sideways on mobile, or a control is invisible or disappears at some widths. Says which focused fix skill to load for each rule and how to work through a report."
---

# Fix ResponsiveLint findings

Every finding names the skill that fixes it in `skill.name` and `skill.file`, and lists the usual causes,
most likely first, in `tries`. Load only the skills the report names:

| Rules | Skill |
| --- | --- |
| icon-size-inconsistency, icon-misaligned | [responsivelint-fix-icons](../responsivelint-fix-icons/SKILL.md) |
| text-overlap | [responsivelint-fix-overlap](../responsivelint-fix-overlap/SKILL.md) |
| squashed-text, broken-word, clipped-text, width-outlier | [responsivelint-fix-cramped-text](../responsivelint-fix-cramped-text/SKILL.md) |
| page-overflow | [responsivelint-fix-overflow](../responsivelint-fix-overflow/SKILL.md) |
| hidden-control, disappears-in-band | [responsivelint-fix-controls](../responsivelint-fix-controls/SKILL.md) |
| text-past-padding, off-center-text, near-miss-alignment, uneven-spacing, proximity, off-scale-spacing, inconsistent-pair-gap | [responsivelint-fix-spacing](../responsivelint-fix-spacing/SKILL.md) |
| larger-text, text-spacing, longer-text, combined-stress | [responsivelint-fix-text-growth](../responsivelint-fix-text-growth/SKILL.md) |
| more-items, list-overflow, empty-list, scroll-fade, last-item-covered | [responsivelint-fix-scroll-edges](../responsivelint-fix-scroll-edges/SKILL.md) |
| small-tap-target, tap-padding-in-layout | [responsivelint-fix-touch](../responsivelint-fix-touch/SKILL.md) |
| under-safe-area, under-keyboard | [responsivelint-fix-insets](../responsivelint-fix-insets/SKILL.md) |
| low-contrast | [responsivelint-fix-contrast](../responsivelint-fix-contrast/SKILL.md) |

## Work through a report

1. Fix errors first, then warnings. Notes (`severity: "info"`) are usually intended.
2. Group findings by element (`elements[0].key`). One cause often produces several findings: an element
   that overflows its row can be squashed at one width and overlap at another.
3. Reproduce each one: open the page at a width inside `bands`, repeat the click named in `states`, and look
   at the element. Compare with a width just outside the band.
4. Check the causes in `tries` in order. The first one is ordered by what was measured, so it is the most
   likely. Read the computed styles of the element and its parent and neighbours before changing anything.
5. Change the layout at its cause, not at the symptom: fixing the neighbour that takes the width is better
   than shrinking the text.
6. Run ResponsiveLint again with the same options. Done means the finding is gone and nothing new appeared.

## What not to do

- Do not hide a problem with `overflow: hidden`, `overflow-x: hidden` on body, a smaller font, or z-index.
- Do not add `data-rl-ignore` to make a report pass. Use it only for a layout that is intended, with a comment
  saying why.
- Do not change unrelated breakpoints; fix the band the finding names.

Each rule also has a longer guide: [rule guides](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules).
