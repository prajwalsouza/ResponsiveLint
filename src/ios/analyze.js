// iOS, the Node half. The Swift package (ios/) drives the real app on a device in an XCUITest: it sweeps
// window sizes (through ResponsiveLintHost) and Dynamic Type sizes, taps read-only controls to find states, and
// writes one snapshot per render. This reads them, runs the shared rules plus the native ones (src/ios/rules.js)
// and sweeps along width. A larger Dynamic Type size is a stress variant: what breaks only there is
// `larger-text`, as on the web.
import {pointFindings} from '../core/rules.js';
import {analyze, measuredSize, selected} from '../core/analyze.js';
import {mergeRepeated} from '../core/merge.js';
import {stressFindings} from '../core/variants.js';
import {iosFindings, pairNorms} from './rules.js';
import {readNative} from '../core/read-snapshots.js';

export const readSnapshots = (dir, reject) => readNative(dir, 'ios', reject);

/** SwiftUI and UIKit fixes, in place of the CSS advice. Same rules, same order of causes. */
export const IOS_RULES = {
  'icon-size-inconsistency': {tries: [
    'The odd icon is sized on its own (a different .font, .imageScale, .frame or a UIImage.SymbolConfiguration): give every icon in the group the same glyph box, for example one modifier on all of them: .font(.system(size: 17)).frame(width: 24, height: 24).',
    'The icon is from another weight or rendering (a filled symbol among outlined ones, a bitmap among SF Symbols, .fontWeight(.bold) on one): use the same symbol variant and .fontWeight for the whole group.',
    'SF Symbols of one point size still differ in their drawn size (a microphone is taller than a plus): put each in the same fixed frame and, where one still looks larger, step its .imageScale or font size down so they match optically.',
  ]},
  'text-overlap': {tries: [
    'A view placed with .overlay, .offset, .position or a ZStack sits on text that wraps at this size: put the two in an HStack (the text with .layoutPriority(1)) or a VStack, so they take turns instead of stacking.',
    'A fixed .frame(height:) cannot grow when the text wraps or Dynamic Type is larger: use .frame(minHeight:) or let the view size itself.',
    'A negative padding or .offset pulls one view onto another: remove it at these sizes.',
    'A badge or toast is drawn over a title: place it beside the title, or pad the title by the width of the badge.',
  ]},
  'squashed-text': {tries: [
    'A neighbour in the same HStack has a fixed width or will not shrink (.fixedSize(), .frame(width:), .layoutPriority): let it wrap, or stack it below the text in a VStack at compact widths (ViewThatFits or the horizontal size class).',
    'The HStack keeps two columns where one fits better: switch to a VStack with ViewThatFits, or by @Environment(\\.horizontalSizeClass) and dynamicTypeSize.isAccessibilitySize.',
    'Nothing stops the text from shrinking: give it .frame(minWidth: 120) or a higher .layoutPriority.',
  ]},
  'broken-word': {tries: [
    'The view is narrower than one word (a fixed .frame(width:) or an HStack that gives it too little room): let it grow, or move the label to its own line.',
    'A short label in a fixed-width button: shorten it, or show the icon alone with the label as .accessibilityLabel at accessibility sizes.',
    'Let the label shrink as a whole: .lineLimit(1) with .minimumScaleFactor(0.8), keeping the full text available.',
  ]},
  'clipped-text': {tries: [
    'The view has a fixed .frame(width:height:) or a UILabel with fixed constraints: use .frame(minHeight:) or flexible constraints, so it grows with its text and Dynamic Type.',
    'The text is limited to one line (.lineLimit(1), numberOfLines = 1): allow more lines, or shorten the label.',
    'The cut is intended (truncation with an ellipsis): make sure the full text is reachable, for example in a detail view or the accessibility label.',
  ]},
  'page-overflow': {title: 'Content runs past the edge of the screen', why: 'Something is wider than the window, so part of it is drawn off screen and cannot be seen or reached.', tries: [
    'The named view has a fixed .frame(width:) or a UIKit width constraint: use .frame(maxWidth: .infinity) or a flexible constraint.',
    'An HStack of controls does not wrap: use ViewThatFits with a VStack fallback, or a horizontal ScrollView when scrolling is intended.',
    'Wide content such as a table or image: put it in a ScrollView(.horizontal), or use .scaledToFit().',
  ]},
  'width-outlier': {title: 'Breaks only at some screen sizes', tries: [
    'One part of the layout switches on the size class (or a width check) at a different point than another: base both on the same horizontalSizeClass or ViewThatFits.',
    'A neighbour stops wrapping at this size and takes the width: let it wrap, or stack it below this width.',
    'A fixed size takes over at this size: use flexible frames (minWidth/maxWidth) instead of a fixed width.',
  ]},
  'disappears-in-band': {title: 'A control disappears at some screen sizes', tries: [
    'Two size checks hand over at different widths (one hides the regular layout\'s control, the other shows the compact one later): use one horizontalSizeClass check for both.',
    'The control is pushed out of its HStack and clipped: let the row wrap (ViewThatFits) or scroll.',
  ]},
  'longer-text': {tries: ['The view is sized for its English text (.frame(width:), .lineLimit(1)): let it grow or wrap, and test with the longest translation (the double-length pseudolanguage in the scheme options).']},
  'larger-text': {tries: [
    'A view has a fixed .frame(height:) or font size (.font(.system(size:)) without relativeTo:) while its text grows with Dynamic Type: use @ScaledMetric for sizes, .font(.custom(_:size:relativeTo:)), and .frame(minHeight:).',
    'An HStack keeps its items on one line at accessibility sizes: switch to a VStack when dynamicTypeSize.isAccessibilitySize (or with ViewThatFits).',
    'A label is limited to one line: allow wrapping at accessibility sizes (.lineLimit(nil)).',
  ]},
  'inconsistent-pair-gap': {tries: [
    'Each row sets its own spacing (HStack(spacing: 8) here, 12 there, or a .padding on the icon in one place): take the gap from one token, for example a shared row style or Label with one LabelStyle, so every icon → label pair uses it.',
    'The icon frames differ, so equal stack spacing still gives a different visible gap (an SF Symbol in a 24 pt frame next to one in a 28 pt frame): give every icon in the role the same .frame, then the same spacing gives the same gap.',
    'A default spacing (HStack without spacing:, Label\'s default) is mixed with explicit ones: set it explicitly everywhere.',
  ]},
  'tap-padding-in-layout': {tries: [
    'The 44 pt hit area is a .frame or .padding inside the label, so it also pushes the neighbours away: keep the layout box the size of the glyph and enlarge only the hit area, for example .padding(12).contentShape(Rectangle()).padding(-12) inside the label, or .contentShape(Rectangle().inset(by: -12)).',
    'Lay the row out by the visible glyphs (HStack(spacing:) is the gap you want to see) and let the hit areas overlap the spacing; in UIKit keep the image view small and override point(inside:with:) to accept touches in a 44 pt square.',
    'If the padding is meant to be seen, reduce the stack spacing so padding plus spacing equals the designed gap.',
  ]},
  'small-tap-target': {tries: [
    'The button is only as big as its icon: give it .frame(minWidth: 44, minHeight: 44) and .contentShape(Rectangle()), keeping the icon size; in UIKit, enlarge the button or override point(inside:with:).',
    'The hit area can be larger than what is drawn: add padding inside the Button label, not outside it, so the padding is tappable.',
    'Buttons are packed tightly in a row: space them (HStack(spacing:)) so each gets its own 44 pt target.',
  ]},
  'under-safe-area': {tries: [
    'The view uses .ignoresSafeArea() (or edgesIgnoringSafeArea): apply it only to the background (.background(Color.x.ignoresSafeArea())), not to the content.',
    'A fixed .offset, .position or a frame anchored to the screen edge places it at the very top or bottom: use .safeAreaInset(edge:) or pad by the safe area (GeometryReader safeAreaInsets, view.safeAreaLayoutGuide).',
    'A custom bar is pinned to the window edge: pin it to safeAreaLayoutGuide, and let only its background extend under the system area.',
  ]},
  'under-keyboard': {tries: [
    'The composer ignores the keyboard (.ignoresSafeArea(.keyboard) or a frame pinned to the screen bottom): let SwiftUI move it, or put it in .safeAreaInset(edge: .bottom) so it rides on the keyboard.',
    'In UIKit, pin the bar to view.keyboardLayoutGuide.topAnchor instead of the safe area bottom.',
    'In a ScrollView, scroll the focused field into view (ScrollViewReader with .scrollTo on focus) or use .scrollDismissesKeyboard.',
  ]},
  'icon-misaligned': {tries: [
    'The HStack centres its children (the default alignment): use HStack(alignment: .firstTextBaseline), so the icon sits on the first line of the text; for a Label, use the default Label style, which already does this.',
    'Give the icon a frame as tall as one line of the text (@ScaledMetric) and align the row to .top.',
    'In UIKit, constrain the icon\'s centerY to the label\'s firstBaselineAnchor (offset by half the cap height) instead of the label\'s centerY.',
  ]},
  'off-scale-spacing': {tries: [
    'A literal number is used here (spacing: 13, .padding(10)): use the nearest spacing token from the design system.',
    'The gap is the default spacing (HStack and VStack without spacing:, which varies by content) or the sum of two paddings: set spacing explicitly with a token.',
    'The scale is missing a value the design really uses: add it to the declared scale (sweep.spacingScale or --spacing-scale).',
  ]},
  'low-contrast': {tries: [
    'The text colour is a fixed light grey or an opacity on the foreground (.opacity(0.5), Color.gray): use .foregroundStyle(.secondary) or the semantic UIColor.secondaryLabel, which pass on the system backgrounds.',
    'The background changed (a tinted card, the dark appearance) while the text colour did not: take both from the same asset colour with light and dark variants.',
    'Disabled controls are exempt: mark the control .disabled(true) so it is reported as disabled.',
  ]},
};

const CONTENT_SIZES = {
  default: 'default', extraSmall: 'XS', small: 'S', medium: 'M', large: 'L (default)', extraLarge: 'XL', extraExtraLarge: 'XXL', extraExtraExtraLarge: 'XXXL',
  accessibilityMedium: 'AX M', accessibilityLarge: 'AX L', accessibilityExtraLarge: 'AX XL', accessibilityExtraExtraLarge: 'AX XXL', accessibilityExtraExtraExtraLarge: 'AX XXXL',
};
export const typeLabel = (cs) => CONTENT_SIZES[cs] || cs;

/** The order the report lists rules in: the icon groups first (the motivating example), then by severity. */
const FIRST = ['icon-size-inconsistency', 'inconsistent-pair-gap', 'tap-padding-in-layout'];

/** snapshots → report. options: {only, skip, minConfidence, spacingScale, minTapTarget, minContrast, iconTolerance}. */
export function analyzeIOS(all, options = {}) {
  const t0 = Date.now();
  const capture = (s) => (s.host?.simulated ?? (s.host?.scale != null)) ? 'simulated' : 'device';
  all = [...all].sort((a, b) => a.width - b.width || a.height - b.height || capture(a).localeCompare(capture(b)) ||
    a.state.id.localeCompare(b.state.id) || String(a.theme).localeCompare(String(b.theme)) ||
    String(a.contentSize).localeCompare(String(b.contentSize)) || String(a.file).localeCompare(String(b.file)));
  const types = [...new Set(all.map((s) => s.contentSize || 'default'))];
  const baseType = types.includes('default') ? 'default' : types.includes('large') ? 'large' : types[0];
  const snapshots = all.filter((s) => (s.contentSize || 'default') === baseType);
  const declaredScale = !!(options.spacingScale?.length || all.some((s) => s.spacingScale?.length));
  // Pair gaps (icon → text, text → chevron, …) are compared across every screen at once, per size.
  const norms = new Map();
  const normsFor = (s) => {
    if (!norms.has(s.width)) norms.set(s.width, pairNorms(snapshots.filter((x) => x.width === s.width), options.pairTolerance ?? 1));
    return norms.get(s.width);
  };
  const findingsOf = (s) => {
    const p = pointFindings(s, {iconTolerance: options.iconTolerance});
    return {findings: [...p.findings, ...iosFindings(s, {...options, pairNorms: normsFor(s)})], measures: p.measures};
  };
  const meta = new Map();
  const sid = (s) => `${s.state.id}|${s.theme || 'light'}|${capture(s)}`;
  const byWidth = snapshots.map((s) => {
    const {findings, measures} = findingsOf(s);
    meta.set(sid(s), {base: s.state, theme: s.theme || 'light', capture: capture(s)});
    return {state: {id: sid(s), label: s.state.label}, width: s.width, findings, measures, snap: s};
  });
  const widthPass = analyze(byWidth);
  const runs = types.filter((t) => t !== baseType).map((t, i) => ({
    variant: {id: 'type-' + t, family: 'larger-text', grade: 'warning', order: i, label: `Dynamic Type ${typeLabel(t)}`, amount: typeLabel(t)},
    snapshots: all.filter((s) => (s.contentSize || 'default') === t).map((s) => {
      meta.set(sid(s), {base: s.state, theme: s.theme || 'light', capture: capture(s)});
      return {state: {id: sid(s), label: s.state.label}, width: s.width, findings: findingsOf(s).findings, snap: s};
    }),
  }));
  const stress = runs.length ? stressFindings(byWidth, runs, options) : [];
  const snapOf = new Map([...byWidth, ...runs.flatMap((r) => r.snapshots)].map((b) => [b.state.id + '@' + b.width + '@' + (b.snap.contentSize || 'default'), b.snap]));
  const sizeName = new Map();
  const captures = new Set(all.map((s) => s.width + capture(s)));
  for (const s of all) {
    const both = captures.has(s.width + 'device') && captures.has(s.width + 'simulated');
    const label = s.device?.name || `${s.width} × ${s.height}`;
    sizeName.set(s.width + capture(s), both ? `${label} (${capture(s)})` : label);
  }

  const decorate = (f) => {
    const inst = f.instances.map((i) => ({...i, ...meta.get(i.state)}));
    const a = IOS_RULES[f.rule] || {};
    const under = f.underlying ? IOS_RULES[f.underlying] || {} : {};
    let tries = f.underlying ? [...(a.tries || []).slice(0, 1), ...(under.tries || f.tries.slice(1))] : a.tries || f.tries;
    const sz = (f.underlying || f.rule) === 'clipped-text' ? measuredSize(f.measured, 'pt') : '';
    if (sz) tries = [sz + ' ' + tries[0], ...tries.slice(1)];
    const capturesFor = new Set(inst.map((i) => i.capture));
    const sizes = f.widths.flatMap((w) => [...capturesFor].filter((kind) =>
      inst.some((i) => i.width === w && i.capture === kind) || (!inst.some((i) => i.width === w) && sizeName.has(w + kind)))
      .map((kind) => sizeName.get(w + kind)));
    const out = {...f, title: f.underlying ? f.title : a.title || f.title, why: a.why || f.why, tries, fix: tries[0],
      sizes: [...new Set(sizes)], themes: [...new Set(inst.map((i) => i.theme))],
      states: [...new Set(inst.map((i) => i.base.label))],
      suppress: `.accessibilityIdentifier("<id> rl-ignore=${f.rule}")`};
    out.contentSizes = [f.variant?.amount ?? typeLabel(baseType)];
    if (f.rule === 'low-contrast' && f.measured?.ratio < 3) out.severity = 'error';
    if (f.rule === 'off-scale-spacing' && declaredScale) { out.severity = 'warning'; out.confidence = 'medium'; }
    if (f.rule === 'icon-misaligned' && f.measured?.centredOnBlock) out.confidence = 'high';
    const first = inst[0];
    const type = f.variant ? f.variant.id.replace('type-', '') : baseType;
    const snap = first && (snapOf.get(first.state + '@' + first.width + '@' + type) || snapOf.get(first.state + '@' + first.width + '@' + baseType));
    if (snap) out.evidence = {screenshot: snap.screenshot ? [snap.dir, snap.screenshot].filter(Boolean).join('/') : null, width: snap.width,
      height: snap.height, capture: capture(snap), device: snap.device?.name, contentSize: snap.contentSize || 'default', theme: snap.theme || 'light', window: snap.window, rect: first.rect};
    out.instances = inst.slice(0, 50).map(({base, ...i}) => ({...i, state: base.id}));
    return out;
  };
  const findings = mergeRepeated([...widthPass.findings, ...stress].map(decorate).filter((f) => selected(f, options)), widthPass.widths);
  const order = {error: 0, warning: 1, info: 2};
  const firstRank = (f) => (FIRST.includes(f.rule) ? FIRST.indexOf(f.rule) : FIRST.length);
  findings.sort((a, b) => firstRank(a) - firstRank(b) || order[a.severity] - order[b.severity] || b.widths.length - a.widths.length);
  const screens = [...new Map(snapshots.map((s) => [s.state.id, s.state])).values()];
  const devices = [...new Set(all.map((s) => s.host?.device).filter(Boolean))];
  return {
    tool: 'responsivelint', platform: 'ios', mode: 'device', unit: 'pt',
    device: devices[0] || all[0]?.host?.device || null, hosted: all.some((s) => capture(s) === 'simulated'),
    widths: widthPass.widths, sizes: [...sizeName.values()], contentSizes: types,
    themes: [...new Set(all.map((s) => s.theme || 'light'))], states: screens, renders: all.length,
    spacingScale: options.spacingScale || all.find((s) => s.spacingScale)?.spacingScale || null,
    findings, seconds: +((Date.now() - t0) / 1000).toFixed(1),
  };
}
