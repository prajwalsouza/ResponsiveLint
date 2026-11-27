# disappears-in-band: A control disappears in a narrow band of widths

## What it finds

A control is visible at the widths on both sides of a band but missing or invisible inside it.

## Common causes

Two media queries that hand over at different widths, for example a mobile button hidden from 760 px while its desktop replacement appears only from 840 px.

## How to fix it

Align the queries so that one layout's control appears exactly where the other's disappears, or use a single query for both.

## Fix it with an agent

Load the [`responsivelint-fix-controls`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-controls/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first.

## When it is intended

Add `data-rl-ignore="disappears-in-band"` to the element or a container to stop this rule there. Use `data-rl-ignore` without a value to stop every rule. Prefer fixing the layout: an ignored finding is still a problem for readers.
