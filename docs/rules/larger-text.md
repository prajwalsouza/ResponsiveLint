# larger-text: Breaks at a larger text size

## What it finds

A problem that appears only when the browser's default text size is raised to 125%, 150% or 200%, which is what people set in their browser's font settings. 200% is the WCAG 1.4.4 requirement. ResponsiveLint sets the size through Chromium (`Page.setFontSizes`). Text in rem, em or % grows, while text in px does not, the same as in a real browser. Page zoom is covered by the width sweep, since zooming a page narrows its CSS width.

`underlying` names the problem that appears: text-overlap, clipped-text, page-overflow and so on. `variant.amount` is the smallest size at which it happens.

## How to fix it

Size the boxes around text in the same units as the text. Use `min-height` instead of `height`, and rem or em instead of px for heights, line-heights and offsets near text. Let rows wrap. The [`responsivelint-fix-text-growth`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-text-growth/SKILL.md) skill walks through it.

## When it is intended

Add `data-rl-ignore="larger-text"`. Large text is a need people have, so prefer fixing the layout.
