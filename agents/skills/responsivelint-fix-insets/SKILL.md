---
name: responsivelint-fix-insets
description: "Use when a ResponsiveLint finding is under-safe-area or under-keyboard: content drawn under the status bar, sensor housing or home indicator, or a focused field or its send button covered by the keyboard."
---

# Fix content under the safe area or the keyboard

## under-safe-area

`measured.edge` is the side (top, bottom, left, right) and `measured.by` how many points of the element are inside the system area; `measured.inset` is the safe area on that side for the device the finding names. Content that scrolls under the home indicator is not reported, nor are full-screen backgrounds.

- SwiftUI: `.ignoresSafeArea()` belongs on backgrounds only: `.background(Color.x.ignoresSafeArea())`. Remove it from content, or replace a fixed `.offset`/`.position` with `.safeAreaInset(edge:)` or padding.
- UIKit: pin to `view.safeAreaLayoutGuide`, not to `view.topAnchor` or the window edge.
- Web: `padding: env(safe-area-inset-top)` and friends with `viewport-fit=cover`.

## under-keyboard

When a text field is focused, the field (`measured.focused: true`) or a control in its row (a send button) is covered by the keyboard by `measured.covered` points.

- SwiftUI: do not use `.ignoresSafeArea(.keyboard)` on a composer; put it in `.safeAreaInset(edge: .bottom)` so it rides on the keyboard, or let the default keyboard avoidance move it.
- UIKit: pin the bar to `view.keyboardLayoutGuide.topAnchor`.
- In scrolling forms, scroll the focused field into view (`ScrollViewReader.scrollTo` on focus).

Run the check again with the same state (the finding's state names the field it focused).
