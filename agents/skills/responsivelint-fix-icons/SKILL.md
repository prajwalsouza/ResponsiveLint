---
name: responsivelint-fix-icons
description: "Use when a ResponsiveLint finding is icon-size-inconsistency or icon-misaligned: one icon in a row, toolbar or repeated role is bigger, smaller, bolder or lighter than its siblings (a microphone larger than the #, @ and + beside it), or an icon beside wrapped text floats between lines instead of sitting on the first line."
---

# Fix icons that do not match their group or their text

## icon-size-inconsistency

Compare the icon in `elements[0]` with the group in `group.name` and `group.keys`. On iOS the box follows the drawn shape for images and buttons when available. Check `measured.kind` for one of three differences.

- `size` compares the longer side (`size` and `usualSize`). The default tolerance is the larger of one unit and 10% of the group's median size.
- `mass` means a similar-sized icon has more than twice or less than half the usual box area. Compare `box` and `usualBox` and check for extra padding.
- `weight` compares line thickness (`stroke` and `usualStroke`) on icons at least 16 units across. Check the symbol weight and icon set.

Fix the outlier, not the group:

- SwiftUI: give every icon in the group the same modifiers, ideally one shared style or token: `.font(.system(size: 17, weight: .regular)).frame(width: 24, height: 24)`. A microphone is taller than a plus at the same point size; put each in the same fixed frame and, if it still reads larger, step its `.imageScale` or font size down until they match optically. Use the same symbol variant (all `.fill` or none) and `.fontWeight`.
- UIKit: one `UIImage.SymbolConfiguration(pointSize:weight:scale:)` for the group, and equal image view constraints.
- Compose: the same `Modifier.size(24.dp)` and the same icon set (`Icons.Outlined` throughout).
- Web: one icon size token (`width` and `height` on every svg), the same `stroke-width`, and the same viewBox padding in the files.

## icon-misaligned

An icon to the left of text should sit on the text's first line. `measured.offset` is how far its centre is from the middle of the first line; `centredOnBlock: true` means it is centred on the whole wrapped block, the default of a centred row.

- SwiftUI: `HStack(alignment: .firstTextBaseline)`, or a `Label`, whose default style already aligns the icon with the first line.
- UIKit: constrain the icon's `centerYAnchor` to the label's `firstBaselineAnchor` (minus half the cap height), not to the label's `centerYAnchor`.
- Web: `align-items: baseline` or `first baseline`, or give the icon a box one line tall and align the row to the start.

After fixing, run the check again at the sizes the finding lists and confirm it is gone.
