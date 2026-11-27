# hidden-control: A control takes space but cannot be seen

## What it finds

A button, link, tab or other focusable control is laid out and can be clicked or focused, but is fully transparent (`opacity` below 0.1) in its resting state. Controls hidden with `visibility: hidden` or `pointer-events: none` are not reported, because they cannot be used either. A native checkbox or radio hidden behind a styled label is a common deliberate pattern and is also skipped.

## Common causes

A control that is meant to appear on hover (`opacity: 0` until `:hover`), which leaves touch and keyboard users with an invisible control.

## How to fix it

Show the control at rest. If it should appear only on hover, take it out of the layout and the tab order until then (`visibility: hidden`), and make sure touch and keyboard users have another way to reach it.

## Fix it with an agent

Load the [`responsivelint-fix-controls`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-controls/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="hidden-control"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
