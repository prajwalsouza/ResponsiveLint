---
name: responsivelint-fix-contrast
description: "Use when a ResponsiveLint finding is low-contrast: text whose colour against its background measures under 4.5:1 (3:1 for large text), the WCAG 1.4.3 minimum."
---

# Fix text with too little contrast

`measured.ratio` is the contrast ratio measured from the render, between `measured.text` (the ink colour) and `measured.background` (the most common colour behind it). `measured.needs` is the minimum: 4.5:1, or 3:1 when the text is large (about 18 pt, `measured.large`). Under 3:1 is an error.

- Use the theme's text colours, which are made to pass: SwiftUI `.foregroundStyle(.primary/.secondary)`, UIKit `UIColor.label`/`secondaryLabel`, Compose `MaterialTheme.colorScheme.onSurface`/`onSurfaceVariant`, CSS custom properties defined per theme.
- A fixed grey or an `.opacity()` on the text usually causes it: darken the colour (or lighten it on a dark background) until the ratio passes.
- Tinted cards and dark mode: take the text and its background from the same asset or theme, so they change together. Check both appearances.
- Tint colours on buttons (system blue is about 4:1 on white) are often just under 4.5:1 for small text: use a darker tint, a heavier or larger label, or a filled button.
- Disabled controls are exempt: mark them disabled so they are reported as such.

The ratio is read from pixels, so text over an image or gradient is measured against its most common colour. Check such findings by eye.
