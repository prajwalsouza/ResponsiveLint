---
name: responsivelint-fix-touch
description: "Use when a ResponsiveLint finding is small-tap-target or tap-padding-in-layout: a control smaller than 44 × 44 points, or a 44-point hit area whose padding pushes the glyphs around it apart."
---

# Fix tap targets that are too small

`measured.width` and `measured.height` are the control's size as the accessibility tree reports it; `measured.minimum` is the target (44 pt by default, `--min-tap-target`). Rows (cells) need 44 pt of height; wide text fields need 30. Links inside a run of text and disabled controls are exempt.

Make the hit area bigger without making the glyph bigger:

- SwiftUI: put the frame inside the button's label, so it is part of the button: `Button { … } label: { Image(systemName: "xmark").frame(minWidth: 44, minHeight: 44).contentShape(Rectangle()) }`. A `.frame` or `.padding` outside the `Button` does not enlarge what can be tapped.
- UIKit: give the button a 44 × 44 size (constraints or `contentEdgeInsets`/configuration padding), or override `point(inside:with:)` to accept touches in a larger rectangle.
- Compose: `Modifier.minimumInteractiveComponentSize()` or `IconButton`, which is 48 dp.
- Web: `min-width: 44px; min-height: 44px`, or padding on the link or button.
- Tightly packed rows: space the controls so each gets its own target; do not let two targets overlap.

## tap-padding-in-layout

The hit area is right but it takes space in the layout: `measured.hitBox` is the frame, `measured.visibleBox` the glyph, and the visible gap to the neighbour (`measured.visibleGap`) is the declared gap between frames (`measured.declaredGap`) plus the padding. `group.name` lists the row.

- SwiftUI: keep the layout box the glyph's size and grow only the hit area: `Image(systemName: "mic").frame(width: 20, height: 20).padding(12).contentShape(Rectangle()).padding(-12)` inside the button label. Then `HStack(spacing:)` is the gap you see.
- UIKit: a small image view with `point(inside:with:)` accepting a 44 pt square, or a button whose `contentEdgeInsets` are cancelled by negative spacing in the stack.
- If the padding is meant to be visible, lower the spacing so padding plus spacing is the designed gap.

Fixing small-tap-target with a frame inside the label can cause this finding: use the pattern above for both.

Run the check again and confirm the finding is gone.
