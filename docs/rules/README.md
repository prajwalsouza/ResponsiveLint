# All checks

Each page says what the check finds, why it matters and how to fix it.

## Words you can’t read

Text that overlaps, is cut off or has no room.

| Check | What it finds |
| --- | --- |
| [text-overlap](text-overlap.md) | Text covers other text |
| [clipped-text](clipped-text.md) | Text cut off by its box |
| [squashed-text](squashed-text.md) | Text squeezed to about one word per line |
| [broken-word](broken-word.md) | A word is split across lines |
| [low-contrast](low-contrast.md) | Text has too little contrast with its background (iPhone only) |

## Things you can’t reach

Content off the screen, under a bar or hidden.

| Check | What it finds |
| --- | --- |
| [page-overflow](page-overflow.md) | The page scrolls sideways |
| [list-overflow](list-overflow.md) | A row of items neither wraps nor scrolls |
| [hidden-control](hidden-control.md) | A control takes space but cannot be seen |
| [disappears-in-band](disappears-in-band.md) | A control disappears in a narrow band of widths |
| [last-item-covered](last-item-covered.md) | The last item stays under a fade or bar |
| [under-safe-area](under-safe-area.md) | Content sits under the status bar, notch or home indicator (iPhone only) |
| [under-keyboard](under-keyboard.md) | The keyboard covers the field being typed in (iPhone only) |
| [small-tap-target](small-tap-target.md) | A tap target is smaller than 44 × 44 pt (iPhone only) |

## Breaks when something changes

Fine as it is, but not at one size or with more content.

| Check | What it finds |
| --- | --- |
| [width-outlier](width-outlier.md) | Breaks only in a narrow band of widths |
| [larger-text](larger-text.md) | Breaks at a larger text size |
| [text-spacing](text-spacing.md) | Breaks with wider text spacing |
| [longer-text](longer-text.md) | Breaks with longer text |
| [more-items](more-items.md) | Breaks with more items |
| [empty-list](empty-list.md) | An empty list leaves a blank area |
| [combined-stress](combined-stress.md) | Breaks only when changes combine |

## Spacing and alignment

Gaps, edges and icons that don’t match the rest of the screen.

| Check | What it finds |
| --- | --- |
| [text-past-padding](text-past-padding.md) | Text runs into its padding or past its edge |
| [off-center-text](off-center-text.md) | A one-line label is off centre in its box |
| [near-miss-alignment](near-miss-alignment.md) | Almost aligned |
| [uneven-spacing](uneven-spacing.md) | One gap in a list differs from the rest |
| [proximity](proximity.md) | Items sit closer to each other than their own parts |
| [off-scale-spacing](off-scale-spacing.md) | A gap is not on the spacing scale (iPhone only) |
| [inconsistent-pair-gap](inconsistent-pair-gap.md) | The same kind of pair uses different gaps (iPhone only) |
| [tap-padding-in-layout](tap-padding-in-layout.md) | A tap target's padding adds visible space to the layout (iPhone only) |
| [icon-size-inconsistency](icon-size-inconsistency.md) | An icon does not match the size or weight of its group |
| [icon-misaligned](icon-misaligned.md) | An icon is not aligned with the first line of its text (iPhone only) |
| [scroll-fade](scroll-fade.md) | A scroll fade is wrong |

The same names work in `--only`, `--skip` and the attribute that silences a finding, for example `data-rl-ignore="text-overlap"`.
