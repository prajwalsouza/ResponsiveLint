# small-tap-target: A tap target is smaller than 44 × 44 pt

## What it finds

A control (button, link, switch, row, tab and so on) whose smaller side is under 44 points, the Apple Human Interface Guidelines minimum (`--min-tap-target`). Rows need 44 pt of height; text fields at least 88 pt wide need 30 pt. Links inside running text and disabled controls are exempt.

## Common causes

A button only as big as its icon; padding outside a SwiftUI `Button` instead of inside its label; tightly packed toolbars.

## How to fix it

Make the hit area 44 × 44 without enlarging the glyph: a frame and `contentShape` inside the button label, constraints, or padding.

## Fix it with an agent

Load the [`responsivelint-fix-touch`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-touch/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=small-tap-target` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=small-tap-target")`. On the web use `data-rl-ignore="small-tap-target"`; in Compose, `Modifier.responsiveLintIgnore("small-tap-target")`.
