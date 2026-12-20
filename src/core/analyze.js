// Turns many snapshots (one per state and width) into findings. Pure functions: no DOM, no Node APIs,
// so the command line and the script tag share them.

const REPO = 'https://github.com/prajwalsouza/ResponsiveLint/blob/main/';

/**
 * Fix skills: one Agent Skill per group of related problems, so an agent loads only the guide it needs.
 * Each finding names its skill by name, by path inside the package and by URL.
 */
export const FIX_SKILLS = {
  'responsivelint-fix-icons': {title: 'Fix icons that do not match their group or their text', rules: ['icon-size-inconsistency', 'icon-misaligned']},
  'responsivelint-fix-overlap': {title: 'Fix text drawn over other text', rules: ['text-overlap']},
  'responsivelint-fix-cramped-text': {title: 'Fix text that is squeezed or cut off', rules: ['squashed-text', 'broken-word', 'clipped-text', 'width-outlier']},
  'responsivelint-fix-overflow': {title: 'Fix a page that scrolls sideways', rules: ['page-overflow']},
  'responsivelint-fix-controls': {title: 'Fix controls that are invisible or go missing', rules: ['hidden-control', 'disappears-in-band']},
  'responsivelint-fix-spacing': {title: 'Fix padding, alignment and spacing', rules: ['text-past-padding', 'off-center-text', 'near-miss-alignment', 'uneven-spacing', 'proximity', 'off-scale-spacing', 'inconsistent-pair-gap']},
  'responsivelint-fix-touch': {title: 'Fix tap targets that are too small', rules: ['small-tap-target', 'tap-padding-in-layout']},
  'responsivelint-fix-insets': {title: 'Fix content under the safe area or the keyboard', rules: ['under-safe-area', 'under-keyboard']},
  'responsivelint-fix-contrast': {title: 'Fix text with too little contrast', rules: ['low-contrast']},
  'responsivelint-fix-text-growth': {title: 'Fix layouts that break when text grows', rules: ['larger-text', 'text-spacing', 'longer-text', 'combined-stress']},
  'responsivelint-fix-scroll-edges': {title: 'Fix lists, scroll fades and scroll edges', rules: ['more-items', 'list-overflow', 'empty-list', 'scroll-fade', 'last-item-covered']},
};

export const skillFor = (rule) => {
  const name = Object.keys(FIX_SKILLS).find((k) => FIX_SKILLS[k].rules.includes(rule)) || 'responsivelint-fix';
  const file = `agents/skills/${name}/SKILL.md`;
  return {name, file, url: REPO + file};
};

// `tries` lists the usual causes, most likely first, each with the change that usually fixes it.
export const RULES = {
  'icon-size-inconsistency': {pack: 'icons', severity: 'warning', confidence: 'high', title: 'An icon does not match the size or weight of its group',
    why: 'Icons that sit together (one row, toolbar or group) or play the same role across a screen should look one size and one weight; one whose drawn glyph is bigger, smaller, heavier, bolder or lighter reads as a mistake.',
    tries: [
      'The odd icon is sized on its own (a different width and height, font-size or viewBox): give every icon in the group the same box, for example one icon size token (width and height 20px) on all of them.',
      'The icon comes from another set or another weight (filled among outlined, a 2px stroke among 1.5px): use the same icon set and weight, or set the same stroke-width on all of them.',
      'The glyph is drawn larger inside its box (a different viewBox or padding in the file): normalise the artwork, or scale it to match the others optically.',
    ]},
  'text-overlap': {pack: 'text', severity: 'error', confidence: 'high', title: 'Text covers other text',
    why: 'Two pieces of visible text are drawn in the same place, so neither can be read.',
    tries: [
      'An element with position: absolute or fixed sits on text that wraps at this width: place it with flex or grid instead, or move it off the text. Changing z-index only swaps which text is hidden.',
      'A box has a fixed height, so its text spills out when it wraps: remove height, or use min-height.',
      'A negative margin or a transform pulls one element onto another: remove it at these widths.',
      'A toast, tooltip or badge is placed on a toolbar: place it above or beside the toolbar.',
    ]},
  'squashed-text': {pack: 'text', severity: 'warning', confidence: 'high', title: 'Text squeezed to about one word per line',
    why: 'The text has become so narrow that almost every word sits on its own line.',
    tries: [
      'A neighbour in the same row does not wrap (white-space: nowrap, flex-shrink: 0, an auto grid column full of buttons): let it wrap with flex-wrap: wrap, or put it on its own line with grid-template-columns: 1fr.',
      'The row keeps two columns at a width where one fits better: stack them below this width with a media or container query.',
      'Nothing stops the text from shrinking: give it min-width: 12em (or similar).',
    ]},
  'broken-word': {pack: 'text', severity: 'warning', confidence: 'high', title: 'A word is split across lines',
    why: 'The box is narrower than one word, so a word is broken in the middle and is hard to read.',
    tries: [
      'The box is narrower than its longest word: give it min-width: min-content (or a min-width in em), or let the row wrap so it gets more room.',
      'overflow-wrap: anywhere or word-break: break-all lets the browser split any word: use overflow-wrap: break-word, which splits only words that cannot fit on a line of their own.',
      'A short label in a fixed-width box: shorten the label, or show an icon alone with the label as its accessible name.',
    ]},
  'clipped-text': {pack: 'text', severity: 'warning', confidence: 'medium', title: 'Text cut off by its box',
    why: 'A box with overflow hidden is smaller than the text inside it, so part of the text is not shown.',
    tries: [
      'The box has a fixed width or height: remove it, or use min-width or min-height, so the box grows with its text.',
      'The text is not allowed to wrap (white-space: nowrap): allow wrapping.',
      'The cut is intended: add text-overflow: ellipsis and a title with the full text, so the finding becomes a note.',
    ]},
  'page-overflow': {pack: 'overflow', severity: 'error', confidence: 'high', title: 'The page scrolls sideways',
    why: 'Something is wider than the screen, so the whole page can be dragged sideways.',
    tries: [
      'The named element has a fixed width in pixels: use max-width: 100%, or a width in % or fr.',
      'A row of controls or a long word or URL does not wrap: add flex-wrap: wrap, or overflow-wrap: anywhere for long words.',
      'A wide table, code block or image: wrap it in a box with overflow-x: auto, or give images max-width: 100%.',
      'Do not hide the problem with overflow-x: hidden on body or html; it cuts content off instead.',
    ]},
  'hidden-control': {pack: 'visibility', severity: 'warning', confidence: 'medium', title: 'A control takes space but cannot be seen',
    why: 'A button, link or tab is laid out, clickable and focusable, but fully transparent in its resting state, so people do not know it is there.',
    tries: [
      'It appears only on hover (opacity: 0 until :hover): show it at rest, perhaps quieter, because touch screens have no hover.',
      'It should stay hidden until something happens: hide it properly with display: none, visibility: hidden or the hidden attribute until then, so it leaves the tab order too.',
      'Keyboard users cannot find it: also show it on :focus-visible and :focus-within.',
    ]},
  'width-outlier': {pack: 'sweep', severity: 'warning', confidence: 'high', title: 'Breaks only in a narrow band of widths',
    why: 'This element looks normal at the widths on both sides, but changes sharply inside this band, which is how layout bugs between breakpoints show up.',
    tries: [
      'One part of the layout switches at a breakpoint before another does (a sidebar appears before the content stacks): line the two media queries up, or switch the content to a container query.',
      'A neighbour stops wrapping inside the band and takes the width: let it wrap, or stack it below this width.',
      'A fixed size takes over inside the band: replace it with min(), max() or clamp().',
    ]},
  'disappears-in-band': {pack: 'sweep', severity: 'warning', confidence: 'medium', title: 'A control disappears in a narrow band of widths',
    why: 'The control is visible at the widths on both sides but not inside this band.',
    tries: [
      'Two media queries hand over at different widths (one hides the desktop control, the other shows the mobile one a few pixels later): use the same width for both, or one query.',
      'max-width and min-width both use the same number, so one pixel shows neither: use max-width: 767px with min-width: 768px, or a range query.',
      'The control is pushed out of its row and clipped: let the row wrap.',
    ]},
  // Stress rules: the layout is fine with the page's own text and breaks after a realistic change. Each
  // finding names the underlying rule (text-overlap, clipped-text, ...) in `underlying`.
  'larger-text': {pack: 'stress', severity: 'warning', confidence: 'high', title: 'Breaks at a larger text size',
    why: 'People raise the browser text size; this layout breaks when they do.',
    tries: [
      'A box has a height, width or line-height in px while its text is in rem or em: size the box in rem or em as well, or use min-height instead of height.',
      'A row keeps its items on one line: let it wrap (flex-wrap: wrap) or stack it with a container query that also reacts to text size (use em in the query).',
      'Spacing in px around text that grows: use em so the spacing grows with it.',
    ]},
  'text-spacing': {pack: 'stress', severity: 'warning', confidence: 'high', title: 'Breaks with wider text spacing',
    why: 'WCAG 1.4.12 asks that content still works when people raise line, letter, word and paragraph spacing; this layout does not.',
    tries: [
      'A box has a fixed height: use min-height, so the box grows when line-height rises to 1.5.',
      'A label is sized to fit its text exactly (width in px or ch): let it grow, or allow it to wrap.',
      'overflow: hidden on a text box hides the extra lines: remove it, or let the box scroll.',
    ]},
  'longer-text': {pack: 'stress', severity: 'warning', confidence: 'medium', title: 'Breaks with longer text',
    why: 'Translations and real data are often longer than the text the page was designed with.',
    tries: [
      'The element is sized for its current text (a width in px, white-space: nowrap, a fixed number of columns): let it wrap or grow, and test with the longest label your data or translations hold.',
      'A row of tabs, chips or buttons cannot fit longer labels: let it wrap or scroll sideways, or move overflow into a "More" menu.',
      'A label is cut by a line clamp or ellipsis: make sure the full text is reachable (a title, a tooltip or a details view).',
    ]},
  'more-items': {pack: 'stress', severity: 'warning', confidence: 'medium', title: 'Breaks with more items',
    why: 'Lists hold whatever the data holds; this layout breaks at a count the page did not show.',
    tries: [
      'A box around the list has a fixed height without scrolling: use max-height with overflow-y: auto, or let it grow.',
      'A row of items (tabs, chips, toolbar buttons) cannot take more: let it wrap, scroll sideways, or move extra items into a "More" menu.',
      'With no items the layout collapses or leaves a blank area: show an empty state that says there is nothing yet and what to do.',
    ]},
  'combined-stress': {pack: 'stress', severity: 'warning', confidence: 'medium', title: 'Breaks only when changes combine',
    why: 'Real use stacks changes: a larger text size and a longer translation, or text spacing and a long list. Each change alone is fine here, but together they break the layout.',
    tries: [
      'The element has room for one change but not two: remove the fixed size or nowrap that makes it tight, so it can grow with both (see the rule pages of the changes named).',
      'A breakpoint or container query switches on the default text size only: base it on rem or em, so a larger text size also gets the roomier layout.',
      'Test the combination the finding names after the fix: each change alone passing does not mean the two together do.',
    ]},
  'text-past-padding': {pack: 'spacing', severity: 'warning', confidence: 'medium', title: 'Text runs into its padding or past its edge',
    why: 'Text in a box with visible edges should keep inside the padding; here it crowds or crosses the edge, so the box looks broken.',
    tries: [
      'A fixed width or height on the box (or white-space: nowrap on its text) is smaller than the text needs here: use min-width or min-height, or let the text wrap.',
      'A negative margin, text-indent or transform moves the text toward the edge: remove it at these sizes.',
      'The padding is set in px while the text grows in rem or em: set the padding in em, so it grows with the text.',
    ]},
  'off-center-text': {pack: 'spacing', severity: 'info', confidence: 'low', title: 'A one-line label is off centre in its box',
    why: 'A label in a button, chip or tab reads as centred; when the space above and below it differs, the control looks misaligned.',
    tries: [
      'The box has a fixed height and the text a different line-height: centre it with display: inline-flex; align-items: center, or use padding instead of height.',
      'Asymmetric padding (padding-top and padding-bottom differ): make them equal, or compensate only for the font\'s own ascent.',
      'An icon or badge beside the text changes the line box: align the row with align-items: center.',
    ]},
  'near-miss-alignment': {pack: 'spacing', severity: 'warning', confidence: 'low', title: 'Almost aligned: 1.5–4 px off a shared edge',
    why: 'Siblings in a column share a left edge, and this one misses it by a few pixels: too little to look intended, enough to look like a mistake.',
    tries: [
      'One sibling has a different padding, border or margin at this width: use the same spacing token for all of them, or move the border inside with box-shadow: inset.',
      'A media query changes the margin or padding of some items but not others: change them together.',
      'The text starts with a glyph that has side bearing (a quote mark, an icon font): use hanging-punctuation or align the box instead of the text.',
    ]},
  'uneven-spacing': {pack: 'spacing', severity: 'warning', confidence: 'medium', title: 'One gap in a list differs from the rest',
    why: 'Items of one kind keep a steady gap; one gap that is much larger or smaller breaks the rhythm and suggests a group that is not there.',
    tries: [
      'One item has its own margin (a first or last child rule, a modifier class, a collapsed margin): space the list with gap on the parent instead of margins on items.',
      'An item wraps to more lines at this width and its margin is in em or %: use a fixed spacing token.',
      'Something is inserted between the items at this width (an ad, a divider, an empty element): give it the same spacing or hide it when empty.',
    ]},
  'proximity': {pack: 'spacing', severity: 'warning', confidence: 'medium', title: 'Items sit closer to each other than their own parts',
    why: 'People group what is close together (Gestalt proximity). When the parts of one item are further apart than two items are, the list reads as the wrong groups.',
    tries: [
      'The gap between items shrinks at this width (margin in vw or %, a smaller gap) while the gap inside an item does not: keep the gap between items larger than any gap inside one.',
      'Separate the items visibly: a divider, a background or a border makes the group regardless of spacing (common region).',
      'Reduce the space inside an item, for example between a title and its description.',
    ]},
  'list-overflow': {pack: 'scroll', severity: 'warning', confidence: 'high', title: 'A row of items neither wraps nor scrolls',
    why: 'Items of a horizontal list (tabs, chips, a toolbar) run past the edge of their row, so some cannot be seen or reached.',
    tries: [
      'The row is display: flex without wrapping: add flex-wrap: wrap, or let it scroll with overflow-x: auto (and show that it scrolls).',
      'The items do not shrink (white-space: nowrap, flex-shrink: 0): let labels wrap, or move extra items into a "More" menu below a width.',
      'The row is cut by overflow: hidden on purpose: then make it scroll instead (overflow-x: auto), so the hidden items can be reached.',
    ]},
  'empty-list': {pack: 'scroll', severity: 'warning', confidence: 'medium', title: 'An empty list leaves a blank area',
    why: 'With no items, the list keeps its size but shows nothing, so the page looks broken instead of empty. ResponsiveLint empties the list in its own copy of the page, so an empty state your app adds from its own data does not show here: check with real empty data before fixing.',
    tries: [
      'Show an empty state in the list: a sentence saying there is nothing yet, and the action that adds the first item.',
      'The list has a fixed height or min-height: let it shrink to its content when it is empty.',
      'The empty state exists but is drawn outside the list (a sibling shown by your app): check with real empty data, and ignore this note if it shows.',
    ]},
  'scroll-fade': {pack: 'scroll', severity: 'warning', confidence: 'medium', title: 'A scroll fade is wrong',
    why: 'A fade at the edge of a scroll box says "there is more this way". It should show only where there is more, and blend into the background.',
    tries: [
      'The fade is always on: show it only when the box can scroll further that way (toggle it on scroll, or use a scroll-driven animation: animation-timeline: scroll()).',
      'The fade is a fixed colour (often white): make its solid end the same colour as the background behind it, through the same theme variable, or use mask-image so it fades the content instead of painting over it.',
      'There is nothing to scroll: hide the fade when the content fits.',
    ]},
  'last-item-covered': {pack: 'scroll', severity: 'warning', confidence: 'medium', title: 'The last item stays under a fade or bar',
    why: 'Scrolled all the way, the last item is still covered by a fade or a sticky bar, so it cannot be read or tapped.',
    tries: [
      'Add space after the last item as tall as the fade or bar: padding-bottom on the scroll box, or scroll-padding-bottom, so the last item scrolls clear.',
      'Hide the fade at the end of the scroll.',
      'A fixed or sticky bar sits over the end of the page: add padding-bottom to the page as tall as the bar.',
    ]},
  // Native rules (iOS today; any adapter that fills the fields can use them). See src/ios/rules.js.
  'inconsistent-pair-gap': {pack: 'tokens', severity: 'warning', confidence: 'medium', title: 'The same kind of pair uses different gaps',
    why: 'Pairs of the same kind (icon and label, checkbox and text, avatar and name, value and chevron) should use one gap everywhere, on this screen and across screens; one that is wider or tighter looks like a mistake and breaks the rhythm.',
    tries: [
      'Rows set their own gap (a margin or gap here, another there): take it from one spacing token shared by every row of that kind.',
      'The icons have different box sizes, so the same gap looks different: give the icons one box size.',
      'A default gap is mixed with explicit ones: set it explicitly everywhere.',
    ]},
  'tap-padding-in-layout': {pack: 'touch', severity: 'warning', confidence: 'medium', title: 'A tap target\'s padding adds visible space to the layout',
    why: 'The hit area should be larger than the glyph without moving anything: when the padding that makes a 44-point target takes space in the layout, the visible gap between the glyph and its neighbour becomes the declared gap plus that padding.',
    tries: [
      'The hit area is padding or a fixed size on the element that lays out: keep the laid-out box the size of the glyph and extend only the clickable area (a pseudo-element with negative inset, or negative margins that cancel the padding).',
      'Lay out the row by the visible glyphs and let the hit areas overlap the gaps.',
      'If the padding is meant to be seen, reduce the gap so padding plus gap equals the designed spacing.',
    ]},
  'small-tap-target': {pack: 'touch', severity: 'warning', confidence: 'high', title: 'A tap target is smaller than 44 × 44 pt',
    why: 'Controls smaller than 44 × 44 points are hard to hit, especially for people with tremors or large fingers (Apple HIG; WCAG 2.5.5 asks for 44 CSS px).',
    tries: [
      'The control is only as big as its icon or text: give it a minimum size of 44 × 44 (min-width and min-height, or padding), keeping the icon the same size.',
      'The hit area can be larger than what is drawn: extend it with padding or a larger clickable box around the icon.',
      'Controls are packed tightly in a row: space them so each gets its own 44-wide target.',
    ]},
  'under-safe-area': {pack: 'insets', severity: 'error', confidence: 'high', title: 'Content sits under the status bar, notch or home indicator',
    why: 'Part of the element is in the area the system draws over (status bar, sensor housing, home indicator or rounded corners), so it is hidden or cannot be tapped.',
    tries: [
      'The element ignores the safe area: keep content inside it and let only backgrounds extend to the edges (env(safe-area-inset-*) on the web).',
      'A fixed offset or position places it at the very top or bottom: anchor it to the safe area instead.',
      'A scroll view or list lets content run under a transparent bar: add the bar height and the safe-area inset as content padding, or use an opaque or blurred bar.',
    ]},
  'under-keyboard': {pack: 'insets', severity: 'error', confidence: 'high', title: 'The keyboard covers the field being typed in',
    why: 'When the keyboard opens, the focused field or its send button stays under it, so people cannot see what they type or reach the control.',
    tries: [
      'The layout does not move up with the keyboard: let the container respect the keyboard (the visual viewport on the web), or scroll the focused field into view.',
      'A bottom bar is pinned to the screen edge: pin it to the keyboard instead.',
      'The page height is fixed to the full screen (100vh on the web, a fixed frame natively): size it to the visible area so it shrinks when the keyboard opens.',
    ]},
  'icon-misaligned': {pack: 'alignment', severity: 'warning', confidence: 'medium', title: 'An icon is not aligned with the first line of its text',
    why: 'An icon beside text belongs to the first line; when the text wraps and the icon centres on the whole block, it floats between lines.',
    tries: [
      'The row centres its children vertically: align the icon to the first line (align-items: baseline or first baseline), or to the top with an offset of half a line.',
      'Give the icon a box as tall as one line of the text and align that box to the top.',
      'The icon or its text has extra padding or a different font size than its siblings: remove the padding, or match the line height so the first lines line up.',
    ]},
  'off-scale-spacing': {pack: 'tokens', severity: 'info', confidence: 'low', title: 'A gap is not on the spacing scale',
    why: 'The gap between two neighbours, or their inset from the edge, is not one of the declared spacing tokens, so the layout drifts from its rhythm.',
    tries: [
      'A literal number is used for this gap: use the nearest spacing token instead.',
      'The gap is the sum of two paddings or a default spacing: set the spacing explicitly with a token, and remove the extra padding.',
      'The scale is missing a value the design really uses: add it to the declared scale (spacingScale).',
    ]},
  'low-contrast': {pack: 'contrast', severity: 'warning', confidence: 'medium', title: 'Text has too little contrast with its background',
    why: 'WCAG 1.4.3 asks for a contrast ratio of at least 4.5:1 for text (3:1 for large text); this text is lower, so it is hard to read in sunlight or with low vision.',
    tries: [
      'The text colour is a light grey or a tint: use the theme\'s primary or secondary text colour, which are made to pass.',
      'The background changed (a tinted card, an image, the dark theme) while the text colour did not: take both from the same theme so they change together.',
      'Disabled text is exempt: mark the control disabled so assistive technology knows.',
    ]},
};
for (const r of Object.values(RULES)) r.fix = r.tries[0];

export const PACKS = ['text', 'overlap', 'visibility', 'overflow', 'sweep', 'stress', 'scroll', 'spacing', 'icons', 'touch', 'insets', 'alignment', 'tokens', 'contrast'];

/** Merge sorted numbers into bands: [[from, to], ...] using the sweep step to decide adjacency. */
export function bands(widths, allWidths) {
  const sorted = [...new Set(widths)].sort((a, b) => a - b);
  const index = new Map(allWidths.map((w, i) => [w, i]));
  const out = [];
  for (const w of sorted) {
    const last = out[out.length - 1];
    if (last && index.get(w) === index.get(last[1]) + 1) last[1] = w; else out.push([w, w]);
  }
  return out;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/**
 * The self-comparison. For each element, compare its measurement at each width with the same element at
 * neighbouring widths. A width is an outlier when the element departs sharply from its neighbours on both
 * sides and the departure covers only a narrow band.
 */
export function sweepOutliers(series, allWidths, state) {
  const findings = [];
  for (const [key, byWidth] of series) {
    const pts = allWidths.map((w) => byWidth.get(w));
    if (pts.filter(Boolean).length < 5) continue;
    const kind = pts.find(Boolean).kind;
    const odd = new Array(pts.length).fill(false);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const near = [];
      for (let d = 1; d <= 3; d++) { if (pts[i - d]) near.push(pts[i - d]); if (pts[i + d]) near.push(pts[i + d]); }
      if (near.length < 3) continue;
      if (kind === 'text') {
        if (!p) continue;
        const ml = median(near.map((n) => n.lines)), mw = median(near.map((n) => n.words / Math.max(1, n.lines)));
        const wpl = p.words / Math.max(1, p.lines);
        // Sharply worse than its neighbours and also squashed in absolute terms: a column that is merely
        // narrower (four readable words per line) is a design choice, not a break.
        odd[i] = p.words >= 3 && p.lines >= Math.max(3, 2 * ml, ml + 2) && wpl <= 0.5 * mw && wpl <= 2.5;
      } else if (kind === 'control') {
        const visibleNear = near.filter((n) => n.visible).length;
        odd[i] = (!p || !p.visible) && visibleNear >= near.length - 1;
      }
    }
    // Group odd widths into bands; keep only narrow bands with normal widths on both sides.
    let i = 0;
    while (i < pts.length) {
      if (!odd[i]) { i++; continue; }
      let j = i; while (j + 1 < pts.length && odd[j + 1]) j++;
      const before = pts.slice(0, i).some((p, k) => p && !odd[k]);
      const after = pts.slice(j + 1).some((p, k) => p && !odd[j + 1 + k]);
      const narrow = j - i + 1 <= Math.max(1, Math.floor(0.35 * pts.length));
      if (before && after && narrow) {
        const bad = pts[i] || pts.slice(i, j + 1).find(Boolean);
        const good = pts.slice(0, i).reverse().find(Boolean);
        const rule = kind === 'text' ? 'width-outlier' : 'disappears-in-band';
        const marked = (p) => p?.ignore?.includes('all') || p?.ignore?.includes(rule);
        if (pts.slice(i, j + 1).some(marked) || (!bad && marked(good))) { i = j + 1; continue; }
        findings.push({rule, keys: [key], state, widths: allWidths.slice(i, j + 1),
          elements: [{key, text: (bad || good)?.text || ''}],
          rect: bad?.rect || good?.rect, goodWidth: allWidths[allWidths.indexOf(allWidths[i]) - 1],
          measured: kind === 'text' && bad ? {lines: bad.lines, wordsPerLine: +(bad.words / bad.lines).toFixed(1)} : {visible: false},
          expected: kind === 'text' && good ? {lines: good.lines, wordsPerLine: +(good.words / Math.max(1, good.lines)).toFixed(1)} : {visible: true}});
      }
      i = j + 1;
    }
  }
  return findings;
}

const conf = {high: 0, medium: 1, low: 2};
export function selected(f, {only, skip, minConfidence} = {}) {
  const matches = (list) => list.includes(f.pack) || list.includes(f.rule) || (f.rule === 'text-overlap' && list.includes('overlap'));
  return (!only || matches(only)) && (!skip || !matches(skip)) && (!minConfidence || conf[f.confidence] <= conf[minConfidence]);
}

/**
 * snapshots: [{state: {id, label}, width, findings, measures}]
 * options: {only, skip, minConfidence}
 */
export function analyze(snapshots, options = {}) {
  const allWidths = [...new Set(snapshots.map((s) => s.width))].sort((a, b) => a - b);
  const raw = [];
  for (const s of snapshots) for (const f of s.findings) raw.push({...f, state: s.state, widths: [s.width]});
  // Sweep comparison, state by state.
  const states = new Map();
  for (const s of snapshots) { if (!states.has(s.state.id)) states.set(s.state.id, {state: s.state, snaps: []}); states.get(s.state.id).snaps.push(s); }
  for (const {state, snaps} of states.values()) {
    if (snaps.length < 5) continue;
    const series = new Map();
    for (const s of snaps) for (const m of s.measures) {
      if (!series.has(m.key + '|' + m.kind)) series.set(m.key + '|' + m.kind, new Map());
      series.get(m.key + '|' + m.kind).set(s.width, m);
    }
    const keyed = new Map([...series].map(([k, v]) => [k.split('|')[0], v]));
    raw.push(...sweepOutliers(keyed, snaps.map((s) => s.width).sort((a, b) => a - b), state));
  }
  const stateWidths = new Map();
  for (const sn of snapshots) { if (!stateWidths.has(sn.state.id)) stateWidths.set(sn.state.id, new Set()); stateWidths.get(sn.state.id).add(sn.width); }
  // Group by rule and elements: one finding per root cause, listing every width and state.
  const groups = new Map();
  // Choose the representative before the evidence limit, including readings beyond instance 50.
  const weight = (f) => f.rule === 'low-contrast' ? f.measured.ratio :
    f.rule === 'clipped-text' ? Number(!!(f.ellipsis || f.note)) :
    f.rule === 'icon-misaligned' ? Number(!f.measured.centredOnBlock) : 0;
  raw.sort((a, b) => weight(a) - weight(b));
  for (const f of raw) {
    const id = f.rule + '|' + f.keys.join('+');
    if (!groups.has(id)) groups.set(id, {...f, widths: [], states: [], instances: []});
    const g = groups.get(id);
    g.widths.push(...f.widths);
    if (!g.states.some((s) => s.id === f.state.id)) g.states.push(f.state);
    g.instances.push({state: f.state.id, width: f.widths[0], rect: f.rect, measured: f.measured});
  }
  mergeOverlaps(groups);
  const order = {error: 0, warning: 1, info: 2};
  const out = [];
  for (const [id, g] of groups) {
    const meta = RULES[g.rule];
    let severity = meta.severity, confidence = meta.confidence;
    if (g.rule === 'clipped-text' && (g.ellipsis || g.note)) { severity = 'info'; }
    // Spacing is measured against the page's own structure: the same at every width is the design, so it is not
    // reported; what changes with the width (or a stress change) is. Text that runs past its box's edge is a
    // problem either way.
    // Per state: present at every width that state was measured at.
    if (meta.pack === 'spacing' && !(g.rule === 'text-past-padding' && g.measured?.inset < -1)) {
      const steady = g.states.every((st) => {
        const all = stateWidths.get(st.id);
        return all && all.size >= 3 && new Set(g.instances.filter((i) => i.state === st.id).map((i) => i.width)).size === all.size;
      });
      if (steady) continue;
    }
    // A point finding at every width is usually by design; one that comes and goes is the bug.
    const ws = [...new Set(g.widths)].sort((a, b) => a - b);
    const tries = likelyTries(g, meta);
    const title = g.rule === 'scroll-fade' && g.measured?.problem ? `A scroll fade ${g.measured.problem}` : g.rule === 'clipped-text' && g.kind === 'spill' ? 'Text spills out of its box' : g.rule === 'clipped-text' && g.kind === 'scroll' ? 'Text readable only by scrolling a small box' : meta.title;
    out.push({
      id: fingerprint(id), rule: g.rule, pack: meta.pack, severity, confidence, title,
      elements: g.elements, widths: ws, bands: bands(ws, allWidths), everyWidth: ws.length === allWidths.length,
      states: g.states.map((s) => s.label), measured: g.measured, expected: g.expected,
      why: whyFor(g, meta), fix: tries[0], tries, guide: REPO + 'docs/rules/' + g.rule + '.md',
      skill: skillFor(g.rule),
      suppress: `data-rl-ignore="${g.rule}"`, instances: g.instances.slice(0, 50), goodWidth: g.goodWidth,
      ...(g.group ? {group: g.group} : {}),
    });
  }

  out.sort((a, b) => order[a.severity] - order[b.severity] || conf[a.confidence] - conf[b.confidence] || b.widths.length - a.widths.length);
  return {widths: allWidths, findings: out.filter((f) => selected(f, options))};
}

const HOW_PACKS = new Set(['spacing', 'icons', 'touch', 'insets', 'alignment', 'tokens', 'contrast']);

/** The rule's explanation, with what was measured in place of a stock example where there is one. */
function whyFor(g, meta) {
  const sp = g.measured?.split;
  if (HOW_PACKS.has(meta.pack) && g.measured?.how) return `${meta.why} Here ${g.measured.how}.`;
  if (g.rule === 'broken-word' && sp) return `The box is narrower than one word, so "${sp.word}" is broken in the middle (${sp.parts.map((p) => `"${p}"`).join(' / ')}) and is hard to read.`;
  return meta.why;
}

/** What was measured, in words: "Measured: the box is 26 px tall and its text needs 97 px." */
export function measuredSize(m, unit) {
  const r = (n) => Math.round(n * 10) / 10;
  if (m?.contentHeight > m?.boxHeight + 2) return `Measured: the box is ${r(m.boxHeight)} ${unit} tall and its text needs ${r(m.contentHeight)} ${unit}.`;
  if (m?.contentWidth > m?.boxWidth + 2) return `Measured: the box is ${r(m.boxWidth)} ${unit} wide and its text needs ${r(m.contentWidth)} ${unit}.`;
  return '';
}

/** The usual causes, reordered by what was measured, so the first one is the most likely here. */
function likelyTries(g, meta) {
  const t = [...meta.tries];
  const first = (i, text) => { const [x] = t.splice(i, 1); t.unshift(text || x); };
  const m = g.measured || {};
  if (g.rule === 'text-overlap') {
    const top = g.onTop;
    if (top && ['absolute', 'fixed', 'sticky'].includes(top.position)) {
      first(0, `The text on top, ${top.summary}, is taken out of the normal layout: place it with flex or grid instead, or move it so it does not sit on the text. Changing z-index only swaps which text is hidden. (${top.key})`);
    } else if (top && top.position === 'static') first(1);
  } else if (g.rule === 'scroll-fade') {
    if (/match/.test(m.problem || '')) first(1); else if (/nothing scrolls/.test(m.problem || '')) first(2);
  } else if (g.rule === 'clipped-text') {
    if (g.kind === 'spill') first(0, 'The box has a fixed height and overflow: visible, so its text runs out past its background and border: use min-height instead of height, so the box grows with its text.');
    else if (g.kind === 'scroll') first(0, g.note ? 'The text can be read only by scrolling a small box: make the box taller, or let it grow with its text, unless a scrolling region is intended.' : 'The text can be read only by scrolling a small box whose scrollbar is hidden, so nothing shows there is more: show the scrollbar, add a fade or an indicator at the edge, or let the box grow.');
    else if (g.kind === 'clamp') first(2, 'The text is line-clamped, so the cut looks intended: make sure the full text is reachable (a title, a tooltip or a details view).');
    else if (g.kind === 'contain' || g.kind === 'clip-path') first(0, `The box clips with ${g.kind === 'contain' ? 'contain: paint (or strict or content)' : 'clip-path'}, which cuts like overflow: hidden: give the box room for its text, or clip only the decoration that needs it.`);
    else if (g.ellipsis) first(2, 'The cut is marked with an ellipsis, so it looks intended: make sure a title or tooltip gives the full text.');
    else if (m.contentWidth > m.boxWidth && !(m.contentHeight > m.boxHeight)) first(1);
    const sz = measuredSize(m, 'px');
    if (sz) t[0] = sz + ' ' + t[0];
  }
  return t;
}

/**
 * One root cause, one finding: when the same element overlaps several siblings (each link in a nav over a
 * title), report the element and the siblings' parent once, with every width and state.
 */
function mergeOverlaps(groups) {
  const parent = (k) => k.includes('>') ? k.slice(0, k.lastIndexOf('>')) : k;
  const byRoot = new Map();
  for (const [id, g] of groups) {
    if (g.rule !== 'text-overlap') continue;
    const [a, b] = g.keys;
    // Two candidate roots: element a with b's parent, or b with a's parent. Prefer the pairing shared by others.
    for (const [shared, other] of [[a, b], [b, a]]) {
      const root = shared + '~' + parent(other);
      if (!byRoot.has(root)) byRoot.set(root, []);
      byRoot.get(root).push({id, shared, other});
    }
  }
  const done = new Set();
  for (const [root, list] of [...byRoot].sort((x, y) => y[1].length - x[1].length)) {
    const live = list.filter((x) => !done.has(x.id) && groups.has(x.id));
    if (live.length < 2) continue;
    const first = groups.get(live[0].id);
    const shared = live[0].shared, container = parent(live[0].other);
    const sharedEl = first.elements.find((e) => e.key === shared);
    const others = live.map((x) => groups.get(x.id).elements.find((e) => e.key === x.other)?.text).filter(Boolean);
    const merged = {...first, keys: [shared, container], widths: [], states: [], instances: [],
      elements: [sharedEl, {key: container, text: others.join(' · ').slice(0, 60)}]};
    for (const x of live) {
      const g = groups.get(x.id);
      merged.widths.push(...g.widths);
      for (const st of g.states) if (!merged.states.some((s) => s.id === st.id)) merged.states.push(st);
      merged.instances.push(...g.instances);
      groups.delete(x.id); done.add(x.id);
    }
    groups.set('text-overlap|' + shared + '+' + container, merged);
  }
}

export function fingerprint(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
