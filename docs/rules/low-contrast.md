# low-contrast: Text has too little contrast with its background

## What it finds

Text whose ink colour and background, measured from the render, have a contrast ratio under 4.5:1, or 3:1 for large text (WCAG 1.4.3). Under 3:1 is an error. Disabled controls are exempt. The background is the most common colour in the text's box and the ink the most contrasting colour common enough to be strokes, so text over images or gradients should be checked by eye.

## Common causes

Fixed greys and opacity on text; tint colours on small button labels; a tinted card or dark mode that changes the background but not the text.

## How to fix it

Use the theme's text colours, or darken the colour until it passes, in every appearance.

## Fix it with an agent

Load the [`responsivelint-fix-contrast`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-contrast/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=low-contrast` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=low-contrast")`. On the web use `data-rl-ignore="low-contrast"`; in Compose, `Modifier.responsiveLintIgnore("low-contrast")`.
