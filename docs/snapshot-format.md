# Snapshot format

ResponsiveLint's rules never touch a browser or a device. They read **snapshots**. A snapshot is one render of one screen state at one size, written as plain data. An adapter makes snapshots:

- **Web** (`src/core/measure.js`, `webSnapshot()`): reads the page in the browser.
- **Android, no device** (`android/responsivelint-android`): reads a Compose semantics tree or a View tree in a Robolectric test and writes one JSON file per render.
- **iOS, on a device or simulator** (`ios/`): reads the app's accessibility tree from an XCUITest and the screenshot, and attaches one JSON file and PNG per render to the test result. In-app capture writes the files directly.

The same functions turn snapshots into findings:

- `pointFindings(snapshot)` in `src/core/rules.js` finds what is wrong at one size on its own.
- `analyze(snapshots)` in `src/core/analyze.js` groups those findings and compares each element with itself across sizes.

Format id: `responsivelint-snapshot/1`.

## One snapshot

```json
{
  "format": "responsivelint-snapshot/1",
  "platform": "android",
  "toolkit": "compose",
  "screen": "Today",
  "state": {"id": "Today/start", "label": "Today · start"},
  "width": 360,
  "height": 800,
  "fontScale": 1.3,
  "theme": "dark",
  "density": 2,
  "screenshot": "w360-f1.30-dark.png",
  "texts": [],
  "clips": [],
  "controls": [],
  "overflow": null
}
```

| Field | Meaning |
|---|---|
| `width`, `height` | Window size. CSS px on the web, dp on Android and points on iOS. The sweep axis is `width`. |
| `state` | `id` is stable across sizes; `label` is for people. Android states are test steps (`ResponsiveLint.sweep(screen, state)`). |
| `fontScale`, `theme` | Android font scale and appearance. iOS also records the theme. The Android report also sweeps along font scale. |
| `locale`, `items` | Android only: the resource locale (`""` is the default, `en-rXA` and `ar-rXB` are the pseudo-locales) and the list size the test passed (`null` is the real data). Snapshots with another locale or count are compared against the default ones as `longer-text` and `more-items` variants. |
| `screenshot` | Optional PNG next to the JSON file on Android and iOS. Android uses `density` pixels per dp. |

All rectangles are `{left, top, right, bottom}` in the same unit as `width`, in window coordinates (page coordinates on the web).

## texts

One entry per element that draws its own text.

| Field | Meaning |
|---|---|
| `key` | Stable id of the element across sizes. Web: a CSS selector anchored on the nearest id. Android: `#testTag` or the resource id when there is one, otherwise a path such as `root>node:nth-child(2)>text:nth-child(1)`. |
| `text` | The text, with whitespace collapsed. |
| `rects` | One box per line, already cut to what can show (ancestors' clips). Lines are counted from these boxes. |
| `within` | Keys of the element's ancestors. Two texts where one is inside the other are not an overlap. (The web uses DOM containment instead.) |
| `z` | Draw order. When two texts overlap, the higher `z` is reported as the one on top. (The web asks the browser's paint order instead.) |
| `pinned` | Web: fixed or sticky. A pinned text over scrolling text is not an overlap. |
| `covered` | Optional: the text is covered by something opaque. |
| `ignore` | Rules to skip here (`["all"]` or rule names). Web: `data-rl-ignore`. Compose: `Modifier.responsiveLintIgnore(...)`. |

## clips

Boxes that hide part of their text.

| Field | Meaning |
|---|---|
| `key`, `text`, `rect` | The box, its text and its visible rectangle. |
| `clipsX`, `clipsY` | Whether it cuts horizontally or vertically. |
| `contentWidth`, `boxWidth`, `contentHeight`, `boxHeight` | The size the text needs and the size the box gives. A cut of more than 2 units is a finding. |
| `cut` | Optional: the text is cut, though by how much is not known (`contentWidth` and `contentHeight` are null). iOS sets it from the accessibility audit. |
| `ellipsis` | The cut is marked with an ellipsis. On the web this makes it a note. On Android, an ellipsis that appears only above font scale 1 is a warning ("Text cut off at larger font sizes"). |
| `hiddenLines` | Android: about how many lines `maxLines` dropped. |
| `kind` | How it cuts. Web: `hidden`, `contain`, `clip-path`, `scroll`, `spill` or `clamp`. Android: `hidden`, `ellipsis` or `maxLines`. |
| `hiddenScrollbar` | Web, `scroll` only: the scrollbar is hidden by CSS. A scroll box with a scrollbar is not reported. |
| `textWidth`, `textHeight`, `nowrap` | Web, optional: the text's own size (not cut to the box) and whether it wraps. `--combine smart` reads how full each box is (text width over box width for text that does not wrap, text height over box height otherwise) to predict which combinations of changes overflow it. |

## boxes

Optional. Every shown block that holds text, for the spacing rules (padding, alignment, rhythm, proximity).

| Field | Meaning |
|---|---|
| `key`, `parent`, `text` | The box, its parent's key and the start of its text. |
| `sig` | A structural signature (tag, classes, the tags of its children; on Android, role and child roles). Items of one kind share it. |
| `rect`, `ink` | The border box, and the extent of the text drawn inside it. |
| `border`, `padding` | Top, right, bottom, left, in px. Android: zeros (not exposed). |
| `visible` | Its edges can be seen: a background, border or shadow. Android: `false`. |
| `lineHeight`, `lines` | The line height and about how many lines of text it holds. |
| `textAlign`, `display`, `overflow` | Its alignment, display type and whether it clips. |

## controls

Buttons, links and other things that can be clicked.

| Field | Meaning |
|---|---|
| `key`, `text`, `tag`, `rect` | The control, its accessible name, its kind and its box. |
| `visible` | `false` when the control can be clicked but cannot be seen (opacity under 0.1). |
| `exempt` | Web: a native checkbox hidden behind its label, which is a deliberate pattern. |
| `opacity` | Effective opacity, ancestors included. |

The sweep uses controls to find one that **disappears in a narrow band** of sizes.

## icons

Optional. Icons up to 64 units, for `icon-size-inconsistency` (and `icon-misaligned` on iOS).

| Field | Meaning |
|---|---|
| `key`, `text`, `rect` | The icon (or the button that shows it), its accessible name and its box. |
| `box` | The box used to compare icons. Defaults to `rect` when omitted. |
| `boxKind` | On iOS, images and icon buttons use `ink` when the screenshot reveals the drawn shape. Then `box` equals `ink`. Otherwise the kind is `frame` and `box` equals `rect`. |
| `stroke` | Optional: the line thickness of the drawn glyph (2 × ink area ÷ outline length on iOS; the SVG stroke width as drawn on the web). |
| `name` | Optional: the symbol, asset or file. Icons with the same name across a screen form a group. |
| `group` | Optional: a container key; icons with the same group are compared. |
| `ink` | iOS: the extent of the drawn glyph. |

Rows are found from geometry: icons whose centres share a line and sit within their own width (at least 24 units) of each other.

## overflow

`null`, or the content that runs past the right edge of the window:

```json
{"pageWidth": 412, "viewport": 360, "culprits": [{"key": "#toolbar", "text": "Share Export Print", "right": 412}]}
```

The culprits are the outermost elements past the edge that no scroller or clip contains.

## What the Android reader can and cannot see

- **It sees:** the real Compose layout of the screen, its line boxes, `maxLines` and ellipsis, `didOverflowWidth` and `didOverflowHeight`, clipping by ancestors, scrollers (`ScrollAxisRange` semantics), and clickable nodes. For Views it sees `Layout` line boxes, `getEllipsisCount`, `getGlobalVisibleRect`, alpha and clickability.
- **It does not see:** Compose `alpha`, colours or contrast; what is painted over what beyond draw order; anything not in the semantics tree; and canvas drawings.

## iOS

iOS snapshots use points. Beyond the shared fields:

| Field | Meaning |
|---|---|
| `contentSize` | The Dynamic Type size (`default`, `accessibilityExtraLarge`, …). The report prefers `default`, then `large`, then the first size read as its baseline. Other sizes are `larger-text` variants. |
| `theme` | `light` or `dark`. |
| `device`, `host` | The simulated device (`name`, `kind`), and the real device with the scale the simulated window was drawn at. |
| `safeArea` | The simulated device's safe area insets: `top`, `left`, `bottom`, `right`. |
| `keyboard` | The keyboard's rectangle when one is shown, else absent. |
| `elements` | Every text, control and image leaf: `key`, `role` (XCUITest element type), `text`, `rect`, `scrolls` (inside a scroll view), `enabled`, `focused`, `ignore`. |
| `texts[].contrast` | `ratio`, `fg`, `bg` (hex) and `large`, measured from the render. |
| `texts[].rects` | One box per line of ink found in the render. |
| `spacingScale`, `minTapTarget` | What the test declared, if anything. |
| `audit` | The accessibility audit's issues (`type`, `key`, `text`, `detail`). |

Keys are `#identifier` when the element has an accessibilityIdentifier (ResponsiveLint markers removed), else `role("label")`, else a path. A repeated key gets `[2]`, `[3]`.
