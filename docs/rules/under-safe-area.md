# under-safe-area: Content sits under the status bar, notch or home indicator

## What it finds

Text, a control or an image that is at least 2 pt inside the system area at an edge: the status bar and sensor housing at the top, the home indicator at the bottom, the rounded corners in landscape. Content inside a scroll view is not reported at the bottom (it scrolls there by design), nor are full-screen backgrounds.

## Common causes

`.ignoresSafeArea()` on content rather than on its background; fixed offsets or positions from the screen edge; constraints to the view edge instead of the safe area guide.

## How to fix it

Keep content inside the safe area and let only backgrounds extend under the system areas.

## Fix it with an agent

Load the [`responsivelint-fix-insets`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-insets/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=under-safe-area` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=under-safe-area")`. On the web use `data-rl-ignore="under-safe-area"`; in Compose, `Modifier.responsiveLintIgnore("under-safe-area")`.
