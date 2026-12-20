# under-keyboard: The keyboard covers the field being typed in

## What it finds

With a text field focused (discovery focuses fields with one tap and types nothing), the field or a control in its row is covered by the keyboard.

## Common causes

A composer with `.ignoresSafeArea(.keyboard)`; a bar pinned to the screen bottom instead of the keyboard layout guide.

## How to fix it

Put the bar in `.safeAreaInset(edge: .bottom)` or pin it to `keyboardLayoutGuide`; scroll focused fields into view.

## Fix it with an agent

Load the [`responsivelint-fix-insets`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-insets/SKILL.md) skill. Each finding also lists the usual causes in `tries`, most likely first, with SwiftUI and UIKit fixes on iOS.

## When it is intended

On iOS, add `rl-ignore=under-keyboard` to the element's (or a container's) `accessibilityIdentifier`, after its own id: `.accessibilityIdentifier("composer.mic rl-ignore=under-keyboard")`. On the web use `data-rl-ignore="under-keyboard"`; in Compose, `Modifier.responsiveLintIgnore("under-keyboard")`.
