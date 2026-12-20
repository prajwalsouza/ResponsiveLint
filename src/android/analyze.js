// Android no-device mode, the Node half. The Kotlin library (android/) renders the app's real layout on the
// JVM and writes one snapshot per width, font scale and theme. This reads them, runs the same rules as the
// web and sweeps along two axes: width (dp) and font scale.
import {join} from 'node:path';
import {readNative} from '../core/read-snapshots.js';
import {pointFindings} from '../core/rules.js';
import {analyze, bands, measuredSize} from '../core/analyze.js';
import {mergeRepeated} from '../core/merge.js';
import {stressFindings} from '../core/variants.js';
import {issueKey} from '../core/combine.js';

/** What to try first in Compose and Views, in place of the CSS advice. Same rules, same order of causes. */
export const ANDROID_RULES = {
  'icon-size-inconsistency': {title: 'An icon does not match the size or weight of its group', tries: [
    'The odd icon is sized on its own (Modifier.size, a different Icon size or a painter at its intrinsic size): give every Icon in the group the same Modifier.size(24.dp) (one icon size token).',
    'The icon comes from another set or weight (Icons.Filled among Icons.Outlined, a vector with a thicker stroke): use the same icon set and weight for the whole group.',
    'The vector drawable has its own viewport padding: normalise the artwork so its glyph fills the box like the others.',
  ]},
  'text-overlap': {title: 'Text covers other text', tries: [
    'A child placed with Modifier.align, offset or absoluteOffset inside a Box sits on text that wraps at this size: put the two in a Row (the text with Modifier.weight(1f)) or a Column, so they take turns instead of stacking.',
    'A fixed height (Modifier.height, size) cannot grow when the text wraps or the font is larger: use heightIn(min = ...) or wrapContentHeight.',
    'A negative offset or padding pulls one element onto another: remove it at these sizes.',
    'A badge, chip or snackbar is drawn over a toolbar or title: place it beside the title, or give the title end padding the width of the badge.',
  ]},
  'squashed-text': {title: 'Text squeezed to about one word per line', tries: [
    'A neighbour in the same Row has a fixed width (Modifier.width, size, widthIn(min)) or does not shrink: let it wrap with FlowRow, or move it below the text in a Column at narrow widths.',
    'The Row keeps two columns at a width or font scale where one fits better: switch to a Column below a width (BoxWithConstraints or the window size class).',
    'Nothing stops the text from shrinking: give it Modifier.widthIn(min = 120.dp) (or similar).',
  ]},
  'broken-word': {title: 'A word is split across lines', tries: [
    'The box is narrower than the word (a fixed Modifier.width or size, or a Row that gives it too little room): use widthIn(min = ...) so the longest word fits, or move the label to its own line.',
    'A short label beside an icon in a fixed-width button: shorten it, or show the icon alone with the label as contentDescription at large font scales.',
    'Let the label shrink as a whole instead of breaking: maxLines = 1 with TextOverflow.Ellipsis, and the full text in contentDescription.',
  ]},
  'clipped-text': {title: 'Text cut off by its box', tries: [
    'The box has a fixed width or height (Modifier.width, height, size): use widthIn or heightIn with a minimum, so the box grows with its text and the font scale.',
    'The text is limited to one line (maxLines = 1, softWrap = false): allow a second line, or shorten the label.',
    'The cut is intended: keep TextOverflow.Ellipsis and make sure the full text is available, for example in contentDescription or a tooltip.',
  ]},
  'page-overflow': {title: 'Content runs past the edge of the screen', why: 'Something is wider than the window, so part of it is drawn off screen and cannot be seen or reached.', tries: [
    'The named element has a fixed width in dp: use fillMaxWidth(), weight, or widthIn(max = ...).',
    'A Row of controls does not wrap: use FlowRow, or a horizontally scrolling Row (horizontalScroll) when scrolling is intended.',
    'Wide content such as a table or image: put it in a horizontalScroll, or scale it with ContentScale.Fit.',
  ]},
  'hidden-control': {title: 'A control takes space but cannot be seen', tries: [
    'The view has alpha 0 but is still clickable: set visibility to GONE or INVISIBLE, or isClickable = false, until it should show.',
    'It appears only after an animation: make sure it ends visible, or is not clickable while hidden.',
  ]},
  'longer-text': {tries: [
    'The element is sized for its English text (Modifier.width, size, maxLines = 1): let it grow or wrap, and test with the longest translation or data value.',
  ]},
  'width-outlier': {title: 'Breaks only in a narrow band of sizes', tries: [
    'One part of the layout switches at a breakpoint before another does: use the same window size class for both.',
    'A neighbour stops wrapping inside the band and takes the width: let it wrap (FlowRow), or stack it below this width.',
    'A fixed size takes over inside the band: use weight, fillMaxWidth(fraction) or widthIn with both a minimum and a maximum.',
  ]},
  'disappears-in-band': {title: 'A control disappears in a narrow band of sizes', tries: [
    'Two size checks hand over at different widths (one hides the wide layout\'s control, the other shows the narrow one later): use one window size class for both.',
    'The control is pushed out of its Row and clipped: let the Row wrap (FlowRow).',
  ]},
};

/** The font scale treated as the default: 1 if it was rendered, else the one nearest to 1. */
const scalesOf = (snaps) => [...new Set(snaps.map((s) => s.fontScale))].sort((a, b) => Math.abs(a - 1) - Math.abs(b - 1))[0];

/** Read every snapshot under dir (one JSON file per render). */
export const readSnapshots = (dir, reject) => readNative(dir, 'android', reject);

const fsLabel = (f) => (Math.round(f * 100) / 100).toString();

/**
 * snapshots → report. Width axis: each (state, font scale, theme) is swept along width. Font axis: each
 * (state, width, theme) is swept along font scale, for the sweep rules only.
 */
export function analyzeAndroid(all, options = {}) {
  const t0 = Date.now();
  // Locales: the first one swept is the baseline; the others (en-XA, ar-XB) are longer-text variants.
  // Item counts: null is the real data; other counts are more-items variants.
  const locales = [...new Set(all.map((s) => s.locale || ''))];
  const baseLocale = locales.includes('') ? '' : locales[0];
  const counts = [...new Set(all.map((s) => s.items ?? null))];
  const snapshots = all.filter((s) => (s.locale || '') === baseLocale && (s.items ?? null) === null);
  const points = snapshots.map((s) => ({s, ...pointFindings(s)}));
  // Spacing is measured against the screen's own structure: a spacing finding that the default font scale and
  // the light theme also have, at the same width, is the design, not something a larger font or the dark theme
  // caused. (What the default has at every width is then dropped by analyze().)
  const SPACING = new Set(['text-past-padding', 'off-center-text', 'near-miss-alignment', 'uneven-spacing', 'proximity']);
  const baseFont = scalesOf(snapshots);
  const ref = new Set();
  for (const {s, findings} of points) if (s.fontScale === baseFont && s.theme === 'light') for (const f of findings) if (SPACING.has(f.rule)) ref.add(`${s.state.id}|${s.width}|${f.rule}|${f.keys.join('+')}`);
  for (const p of points) if (!(p.s.fontScale === baseFont && p.s.theme === 'light')) p.findings = p.findings.filter((f) => !SPACING.has(f.rule) || !ref.has(`${p.s.state.id}|${p.s.width}|${f.rule}|${f.keys.join('+')}`));
  const meta = new Map();
  const byWidth = points.map(({s, findings, measures}) => {
    const id = `${s.state.id}|f${fsLabel(s.fontScale)}|${s.theme}`;
    meta.set(id, {base: s.state, fontScale: s.fontScale, theme: s.theme});
    return {state: {id, label: s.state.label}, width: s.width, findings, measures, snap: s};
  });
  const widthPass = analyze(byWidth, options);

  // Font axis: the "width" is the font scale in percent, so the same self-comparison runs along it.
  const scales = [...new Set(snapshots.map((s) => s.fontScale))];
  let fontPass = {findings: []};
  if (scales.length >= 5) {
    const byFont = points.map(({s, measures}) => {
      const id = `${s.state.id}|w${s.width}|${s.theme}`;
      meta.set(id, {base: s.state, width: s.width, theme: s.theme});
      return {state: {id, label: s.state.label}, width: Math.round(s.fontScale * 100), findings: [], measures, snap: s};
    });
    fontPass = analyze(byFont, options);
  }

  // Other locales: only what does not happen in the baseline locale, at the same size, font scale and theme.
  const toRun = (s) => { const id = `${s.state.id}|f${fsLabel(s.fontScale)}|${s.theme}`; return {state: {id, label: s.state.label}, width: s.width, findings: pointFindings(s).findings, snap: s}; };
  const itemRuns = counts.filter((n) => n !== null).map((n, i) => ({
    variant: {id: 'items-' + n, family: 'more-items', grade: n === 0 ? 'info' : 'warning', order: i, label: `${n} item${n === 1 ? '' : 's'} in the list`, amount: `${n} item${n === 1 ? '' : 's'}`},
    snapshots: all.filter((s) => s.items === n && (s.locale || '') === baseLocale).map(toRun),
  }));
  const runs = locales.filter((l) => l !== baseLocale).map((l) => ({
    variant: {id: 'locale-' + l, family: 'longer-text', grade: 'warning', order: 0,
      label: l === 'en-rXA' ? 'the en-XA pseudo-locale (longer, accented text)' : l === 'ar-rXB' ? 'the ar-XB pseudo-locale (right to left)' : 'the ' + l + ' locale', amount: l.replace('-r', '-')},
    snapshots: all.filter((s) => (s.locale || '') === l && (s.items ?? null) === null).map((s) => {
      const id = `${s.state.id}|f${fsLabel(s.fontScale)}|${s.theme}`;
      return {state: {id, label: s.state.label}, width: s.width, findings: pointFindings(s).findings, snap: s};
    }),
  }));
  runs.push(...itemRuns);
  const localeFindings = runs.length ? stressFindings(byWidth, runs, options) : [];
  const vkey = (snap) => (snap.items != null ? 'items-' + snap.items : snap.locale || '');
  const snapOf = new Map([...byWidth, ...runs.flatMap((r) => r.snapshots)].map((b) => [b.state.id + '@' + b.width + '@' + vkey(b.snap), b.snap]));
  const findings = [];
  for (const f of widthPass.findings) findings.push(decorate(f, 'width'));
  for (const f of fontPass.findings) findings.push(decorate(f, 'font'));
  for (const f of localeFindings) findings.push(decorate(f, 'width'));

  function decorate(f, axis) {
    const inst = f.instances.map((i) => ({...i, ...meta.get(i.state)}));
    const fontScales = axis === 'font' ? f.widths.map((w) => w / 100) : [...new Set(inst.map((i) => i.fontScale))].sort((a, b) => a - b);
    const widths = axis === 'font' ? [...new Set(inst.map((i) => i.width))].sort((a, b) => a - b) : f.widths;
    const a = ANDROID_RULES[f.rule] || {};
    const under = f.underlying ? ANDROID_RULES[f.underlying] || {} : {};
    const tries = f.underlying ? [...(a.tries || []).slice(0, 1), ...(under.tries || f.tries.slice(1))] : a.tries || f.tries;
    const out = {...f, axis, title: f.underlying ? f.title : a.title || f.title, why: a.why || f.why, tries, fix: tries[0],
      widths, fontScales, themes: [...new Set(inst.map((i) => i.theme))],
      states: [...new Set(inst.map((i) => i.base.label))],
      suppress: `Modifier.responsiveLintIgnore("${f.rule}")`, guide: f.guide};
    if (f.variant?.id.startsWith('locale-')) out.locales = [f.variant.amount];
    if (axis === 'font') {
      out.bands = bands(widths, widthPass.widths);
      out.fontBands = f.bands.map(([x, y]) => [x / 100, y / 100]);
      out.title = f.rule === 'width-outlier' ? 'Breaks only in a narrow band of font sizes' : 'A control disappears in a narrow band of font sizes';
      out.id = f.id + 'f';
    }
    // A cut that appears only when the font is larger than default is a real problem, not a design choice,
    // even when it is marked with an ellipsis.
    if (f.rule === 'clipped-text' && fontScales.length && Math.min(...fontScales) > 1) {
      const from = fsLabel(Math.min(...fontScales));
      out.severity = 'warning';
      out.title = 'Text cut off at larger font sizes';
      out.why = `The text fits at the default font size but is cut off${f.ellipsis ? ' with an ellipsis' : ''} from font scale ${from}, so people who use larger text lose part of it.`;
      const t = ANDROID_RULES['clipped-text'].tries;
      out.tries = f.ellipsis ? [t[1], t[0], t[2]] : [t[0], t[1], t[2]];
      out.fix = out.tries[0];
    }
    const sz = (f.underlying || f.rule) === 'clipped-text' ? measuredSize(f.measured, 'dp') : '';
    if (sz && !out.tries[0].startsWith('Measured')) { out.tries = [sz + ' ' + out.tries[0], ...out.tries.slice(1)]; out.fix = out.tries[0]; }
    // Evidence: the render of the first instance, with the element's box, for the report.
    const first = [...inst].sort((x, y) => (x.fontScale ?? 1) - (y.fontScale ?? 1) || (x.theme === 'light' ? -1 : 1))[0];
    const fw = axis === 'font' ? first?.width : first?.width;
    const sid = axis === 'font' ? `${first.base.id}|f${fsLabel(f.widths[0] / 100)}|${first.theme}` : first?.state;
    const snap = snapOf.get(sid + '@' + fw + '@' + (f.variant ? f.variant.id.replace('locale-', '') : baseLocale)) || snapOf.get(sid + '@' + fw + '@' + baseLocale);
    if (snap) out.evidence = {screenshot: snap.screenshot ? join(snap.dir, snap.screenshot) : null, width: snap.width, fontScale: snap.fontScale,
      theme: snap.theme, density: snap.density, window: snap.window, rect: first.rect};
    out.instances = inst.slice(0, 50).map(({base, ...i}) => ({...i, state: base.id}));
    return out;
  }

  const merged = mergeRepeated(findings, widthPass.widths);
  const order = {error: 0, warning: 1, info: 2};
  merged.sort((a, b) => order[a.severity] - order[b.severity] || b.widths.length - a.widths.length);
  const screens = [...new Map(snapshots.map((s) => [s.state.id, s.state])).values()];
  return {
    tool: 'responsivelint', platform: 'android', mode: 'no-device', unit: 'dp',
    toolkits: [...new Set(snapshots.map((s) => s.toolkit))], locales,
    widths: widthPass.widths, fontScales: scales.sort((a, b) => a - b), themes: [...new Set(snapshots.map((s) => s.theme))],
    states: screens, renders: snapshots.length, findings: merged, seconds: +((Date.now() - t0) / 1000).toFixed(1),
  };
}

/** Android snapshots → the axes and pool for comparing --combine modes (see src/core/bench.js). */
export function androidPool(snaps, {warnings = false} = {}) {
  const widths = [...new Set(snaps.map((s) => s.width))].sort((a, b) => b - a);
  const states = [...new Set(snaps.map((s) => s.state.id))];
  const fonts = [...new Set(snaps.map((s) => s.fontScale))].sort((a, b) => a - b);
  const up = fonts.filter((f) => f > 1);
  const fontLevels = fonts.map((f) => (f === 1 ? {id: 1, cost: 0} : f < 1 ? {id: f, chain: 'smaller', rank: 1 - f, cost: 0} : {id: f, chain: 'larger', rank: f, cost: up.indexOf(f) + 1}));
  const themes = [...new Set(snaps.map((s) => s.theme))].sort((a) => (a === 'light' ? -1 : 1));
  const locales = [...new Set(snaps.map((s) => s.locale || ''))].sort();
  const counts = [...new Set(snaps.map((s) => s.items ?? null))].sort((a, b) => (a === null ? -1 : b === null ? 1 : a - b));
  const itemLevel = (n) => (n === null ? {id: null, cost: 0} : n <= 1 ? {id: n, chain: 'items-' + n, rank: 1, cost: 2 - n} : n <= 5 ? {id: n, chain: 'few', rank: 1, cost: 1} : {id: n, chain: 'more', rank: n, cost: n >= 200 ? 2 : 1});
  const axes = [
    {name: 'width', kind: 'width', levels: widths.map((w) => ({id: w}))},
    {name: 'state', kind: 'category', levels: states.map((s) => ({id: s}))},
    {name: 'font', kind: 'stress', base: fonts.indexOf(1), levels: fontLevels},
    {name: 'theme', kind: 'stress', base: 0, levels: themes.map((t, i) => ({id: t, chain: i ? t : undefined, rank: 1, cost: 0}))},
    {name: 'locale', kind: 'stress', base: locales.indexOf(''), levels: locales.map((l) => (l ? {id: l, chain: l, rank: 1, cost: 1} : {id: '', cost: 0}))},
    {name: 'items', kind: 'stress', base: 0, levels: counts.map(itemLevel)},
  ];
  const pool = snaps.map((s) => ({
    point: [widths.indexOf(s.width), states.indexOf(s.state.id), fonts.indexOf(s.fontScale), themes.indexOf(s.theme), locales.indexOf(s.locale || ''), counts.indexOf(s.items ?? null)],
    issues: [...new Set(pointFindings(s).findings.filter((f) => !warnings || f.severity !== 'info').map((f) => issueKey(s.state.id, f, {withText: true})))],
  }));
  return {axes, pool, stateAxis: 1};
}

