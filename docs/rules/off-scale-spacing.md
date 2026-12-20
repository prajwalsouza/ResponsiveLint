# off-scale-spacing: A gap is not on the spacing scale

## What it finds

The gap between an element and its nearest neighbour above (or to its left) is not one of the spacing tokens, within 0.5 pt. Gaps larger than the largest token are layout, not spacing, and are not checked. Set `sweep.spacingScale` on a `ResponsiveLint.Sweep()` or pass `--spacing-scale` to the command. Otherwise gaps are checked against 0, 2, 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56 and 64 points and findings are notes. Gaps are measured from the top of each row, so an icon centred beside taller text is not counted.

## Common causes

Literal numbers instead of tokens; default stack spacing; two paddings that add up.

## How to fix it

Use the nearest token, or add the value to the scale if the design really uses it.

## Fix it with an agent

Load the [`responsivelint-fix-spacing`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-spacing/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=off-scale-spacing` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=off-scale-spacing")`. On the web use `data-rl-ignore="off-scale-spacing"`; in Compose, `Modifier.responsiveLintIgnore("off-scale-spacing")`.
