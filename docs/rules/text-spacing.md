# text-spacing: Breaks with wider text spacing

## What it finds

A problem that appears only with the WCAG 1.4.12 text spacing: line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em and paragraph spacing 2em. People apply these with a browser extension or a user style sheet.

## How to fix it

Boxes around text need room to grow. Use `min-height` instead of `height`. Avoid `overflow: hidden` on text boxes, and avoid widths fitted exactly to a label. The [`responsivelint-fix-text-growth`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-text-growth/SKILL.md) skill has the steps.

## When it is intended

Add `data-rl-ignore="text-spacing"`.
