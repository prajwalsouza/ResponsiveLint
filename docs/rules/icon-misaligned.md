# icon-misaligned: An icon is not aligned with the first line of its text

## What it finds

An icon (up to 48 pt) to the left of text that wraps to two or more lines, whose centre is more than about a third of a line from the middle of the first line. `measured.centredOnBlock` says it is centred on the whole block instead.

## Common causes

A row that centres its children (SwiftUI `HStack` default, `align-items: center`).

## How to fix it

Align the icon to the first line: `HStack(alignment: .firstTextBaseline)`, a `Label`, or a first-baseline constraint.

## Fix it with an agent

Load the [`responsivelint-fix-icons`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-icons/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=icon-misaligned` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=icon-misaligned")`. On the web use `data-rl-ignore="icon-misaligned"`; in Compose, `Modifier.responsiveLintIgnore("icon-misaligned")`.
