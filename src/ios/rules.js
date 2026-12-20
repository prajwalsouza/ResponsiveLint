// The native point rules: what is wrong at one size on its own, beyond the shared text rules. They read the
// iOS snapshot fields (docs/snapshot-format.md, "iOS"): elements, icons, safeArea, keyboard and each text's
// measured contrast. Pure functions, like src/core/rules.js.

/** The spacing scale used when the app declares none: a 4 pt grid, with 2 for hairline gaps. */
export const DEFAULT_SCALE = [0, 2, 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64];

import {ignoreIndex, recordFinding} from '../core/rules.js';

const r1 = (n) => Math.round(n * 10) / 10;
const w = (r) => r.right - r.left;
const h = (r) => r.bottom - r.top;
const ignores = (ignore, rule) => !!ignore && (ignore.includes('all') || ignore.includes(rule));
const cut = (a, b) => ({left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom)});
const inside = (a, b) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;

/** Roles a person taps. Cells are rows: they are as wide as the screen, so only their height matters. */
const TAPPABLE = new Set(['button', 'link', 'switch', 'toggle', 'slider', 'stepper', 'textField', 'secureTextField', 'searchField',
  'cell', 'tab', 'menuButton', 'popUpButton', 'segment', 'pickerWheel', 'disclosureTriangle', 'incrementArrow', 'decrementArrow']);

/**
 * snap: an iOS snapshot. options: {minTapTarget = 44, minContrast = 4.5, minLargeContrast = 3, spacingScale,
 * spacingTolerance = 0.5}. Returns findings in the same shape as pointFindings.
 */
export function iosFindings(snap, options = {}) {
  const out = [];
  const index = ignoreIndex(snap);
  const add = (f) => recordFinding(index, out, f);
  const els = snap.elements || [];
  tapTargets(snap, els, add, options);
  safeArea(snap, els, add);
  keyboard(snap, els, add);
  iconAlignment(snap, els, add);
  pairGapFindings(snap, add, options);
  tapPaddingInLayout(snap, els, add, options);
  spacingScale(snap, els, add, options);
  contrast(snap, add, options);
  return out;
}

function tapTargets(snap, els, add, {minTapTarget} = {}) {
  const min = minTapTarget ?? snap.minTapTarget ?? 44;
  const texts = els.filter((e) => e.role === 'staticText' || e.role === 'textView');
  for (const e of els) {
    if (!TAPPABLE.has(e.role) || e.enabled === false || ignores(e.ignore, 'small-tap-target')) continue;
    const ww = w(e.rect), hh = h(e.rect);
    if (ww < 1 || hh < 1) continue;
    // A link inside a run of text is exempt (WCAG 2.5.8 inline exception).
    if (e.role === 'link' && texts.some((t) => inside(e.rect, t.rect))) continue;
    // Text fields are wide; the system's own rounded field is 34 pt tall. A wide field needs 30 pt of height.
    const field = ['textField', 'searchField', 'secureTextField'].includes(e.role) && ww >= 88;
    const short = e.role === 'cell' ? hh < min - 0.5 : field ? hh < 30 : Math.min(ww, hh) < min - 0.5;
    if (!short) continue;
    add({rule: 'small-tap-target', keys: [e.key], elements: [{key: e.key, text: e.text || e.role}], rect: e.rect,
      measured: {width: r1(ww), height: r1(hh), minimum: min, how: `it is ${r1(ww)} × ${r1(hh)} pt, under the ${min} × ${min} pt minimum`}});
  }
}

function safeArea(snap, els, add) {
  const s = snap.safeArea, win = snap.window || {width: snap.width, height: snap.height};
  if (!s) return;
  const safe = {left: s.left, top: s.top, right: win.width - s.right, bottom: win.height - s.bottom};
  for (const e of els) {
    if (!e.text && !TAPPABLE.has(e.role) && e.role !== 'image') continue;
    if (ignores(e.ignore, 'under-safe-area')) continue;
    const r = e.rect;
    if (w(r) < 2 || h(r) < 2 || r.bottom <= 0 || r.top >= win.height || r.right <= 0 || r.left >= win.width) continue;
    // Full-width bars and backgrounds may run under the system areas; their content may not.
    if (w(r) >= 0.95 * win.width && h(r) >= 0.6 * win.height) continue;
    const over = [];
    if (s.top > 0 && r.top < safe.top - 1) over.push(['top', Math.min(safe.top, r.bottom) - Math.max(0, r.top)]);
    // Content that scrolls passes under the home indicator by design; at rest only fixed content is a problem.
    if (s.bottom > 0 && !e.scrolls && r.bottom > safe.bottom + 1) over.push(['bottom', Math.min(win.height, r.bottom) - Math.max(safe.bottom, r.top)]);
    if (s.left > 0 && r.left < safe.left - 1) over.push(['left', Math.min(safe.left, r.right) - Math.max(0, r.left)]);
    if (s.right > 0 && !e.scrolls && r.right > safe.right + 1) over.push(['right', Math.min(win.width, r.right) - Math.max(safe.right, r.left)]);
    const worst = over.filter(([, by]) => by >= 2).sort((a, b) => b[1] - a[1])[0];
    if (!worst) continue;
    add({rule: 'under-safe-area', keys: [e.key], elements: [{key: e.key, text: e.text || e.role}], rect: r,
      measured: {edge: worst[0], by: r1(worst[1]), inset: r1(s[worst[0]]),
        how: `${r1(worst[1])} pt of it is inside the ${worst[0]} system area (the safe area starts ${r1(s[worst[0]])} pt from that edge)`}});
  }
}

function keyboard(snap, els, add) {
  const k = snap.keyboard;
  if (!k) return;
  const focused = els.find((e) => e.focused);
  if (!focused) return;
  // The field being typed in, and the controls in its row (a send button).
  const row = els.filter((e) => e === focused || (TAPPABLE.has(e.role) && e.rect.top < focused.rect.bottom && e.rect.bottom > focused.rect.top));
  for (const e of row) {
    if (ignores(e.ignore, 'under-keyboard')) continue;
    const c = cut(e.rect, k);
    const covered = Math.max(0, h(c)) * (w(c) > 0 ? 1 : 0);
    if (covered < Math.min(8, 0.3 * h(e.rect))) continue;
    add({rule: 'under-keyboard', keys: [e.key], elements: [{key: e.key, text: e.text || e.role}], rect: e.rect,
      measured: {covered: r1(covered), height: r1(h(e.rect)), focused: e === focused,
        how: `the keyboard covers ${r1(covered)} of its ${r1(h(e.rect))} pt${e === focused ? ' while it is focused' : ', in the row of the focused field'}`}});
  }
}

/**
 * An icon to the left of text, in the same row: its centre should sit on the text's first line. Each text
 * gives its line boxes in `lines` (from the render) or, failing that, rects in snap.texts.
 */
function iconAlignment(snap, els, add) {
  const icons = (snap.icons || []).filter((i) => w(i.rect) <= 48 && h(i.rect) <= 48);
  const texts = snap.texts || [];
  for (const ic of icons) {
    if (ignores(ic.ignore, 'icon-misaligned')) continue;
    const ink = ic.ink || ic.rect;
    const cy = (ink.top + ink.bottom) / 2;
    // The nearest text that starts just right of the icon and shares its row.
    const t = texts.filter((t) => {
      const b = bounds(t.rects);
      return b.left >= ic.rect.right - 1 && b.left - ic.rect.right <= 20 && b.top <= cy + 2 && b.bottom >= cy - 2 && !(t.within || []).includes(ic.key);
    }).sort((a, b) => bounds(a.rects).left - bounds(b.rects).left)[0];
    if (!t || t.rects.length < 2) continue; // with one line, the first line is the whole text
    const first = t.rects[0];
    const lineH = h(first);
    const firstCy = (first.top + first.bottom) / 2;
    const block = bounds(t.rects), blockCy = (block.top + block.bottom) / 2;
    const off = cy - firstCy;
    if (Math.abs(off) <= Math.max(3, 0.3 * lineH)) continue;
    const onBlock = Math.abs(cy - blockCy) <= Math.max(2, 0.15 * lineH);
    add({rule: 'icon-misaligned', keys: [ic.key], elements: [{key: ic.key, text: ic.text || ic.name || 'icon'}, {key: t.key, text: t.text.slice(0, 60)}], rect: ic.rect,
      measured: {offset: r1(off), lines: t.rects.length, centredOnBlock: onBlock,
        how: `its centre is ${r1(Math.abs(off))} pt ${off > 0 ? 'below' : 'above'} the middle of the first line${onBlock ? ', centred on the whole text block instead' : ''}`}});
  }
}

const bounds = (rs) => ({left: Math.min(...rs.map((r) => r.left)), top: Math.min(...rs.map((r) => r.top)), right: Math.max(...rs.map((r) => r.right)), bottom: Math.max(...rs.map((r) => r.bottom))});

/**
 * Gaps between neighbours (the next element below, the next to the right) and the inset of content from the
 * screen's leading edge, against the spacing scale. Only gaps up to the largest token are spacing; larger ones
 * are layout. Each element is reported once, with its worst gap.
 */
function spacingScale(snap, els, add, options) {
  const declared = options.spacingScale || snap.spacingScale;
  const scale = (declared && declared.length ? declared : DEFAULT_SCALE).slice().sort((a, b) => a - b);
  const tol = options.spacingTolerance ?? 0.5;
  const max = scale[scale.length - 1];
  const leaves = els.filter((e) => (e.text || TAPPABLE.has(e.role) || e.role === 'image') && w(e.rect) >= 4 && h(e.rect) >= 4 && !ignores(e.ignore, 'off-scale-spacing'));
  const nearest = (g) => scale.reduce((best, s) => (Math.abs(s - g) < Math.abs(best - g) ? s : best), scale[0]);
  const worst = new Map();
  const consider = (e, other, gap, axis) => {
    if (gap < 0.5 || gap > max + tol) return;
    const n = nearest(gap);
    if (Math.abs(n - gap) <= tol) return;
    const prev = worst.get(e.key);
    if (!prev || Math.abs(n - gap) > Math.abs(prev.nearest - prev.gap)) worst.set(e.key, {e, other, gap, nearest: n, axis});
  };
  const overlapX = (a, b) => Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
  const overlapY = (a, b) => Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
  // Each element's gap to what is above it and to what is left of it: the nearest edge among everything that
  // shares its column (or row), so a small icon centred beside tall text does not count as its row's edge.
  for (const b of leaves) {
    const above = leaves.filter((a) => a !== b && a.rect.bottom <= b.rect.top + 0.5 && overlapX(a, b) >= 1 && !b.within?.includes(a.key));
    // Only the top of a row keeps the gap: an icon centred beside taller text starts lower by design.
    const rowTop = !leaves.some((c) => c !== b && overlapY(c, b) >= 1 && overlapX(c, b) <= 0 && c.rect.top < b.rect.top - 0.5);
    if (above.length && rowTop) { const a = above.reduce((x, y) => (y.rect.bottom > x.rect.bottom ? y : x)); consider(b, a, b.rect.top - a.rect.bottom, 'vertical'); }
    const left = leaves.filter((a) => a !== b && a.rect.right <= b.rect.left + 0.5 && overlapY(a, b) >= 1);
    if (left.length) { const a = left.reduce((x, y) => (y.rect.right > x.rect.right ? y : x)); consider(b, a, b.rect.left - a.rect.right, 'horizontal'); }
  }
  for (const {e, other, gap, nearest: n, axis} of worst.values()) {
    add({rule: 'off-scale-spacing', keys: [e.key], elements: [{key: e.key, text: e.text || e.role}, {key: other.key, text: other.text || other.role}], rect: e.rect,
      declared: !!(declared && declared.length),
      measured: {gap: r1(gap), nearest: n, axis, scale: scale.join(' '),
        how: `the ${axis} gap to "${(other.text || other.role).slice(0, 30)}" is ${r1(gap)} pt; the nearest token is ${n}`}});
  }
}

function contrast(snap, add, {minContrast, minLargeContrast} = {}) {
  const min = minContrast ?? 4.5, large = minLargeContrast ?? 3;
  for (const t of snap.texts || []) {
    const c = t.contrast;
    if (!c || !(c.ratio > 0) || t.enabled === false || ignores(t.ignore, 'low-contrast')) continue;
    const need = c.large ? large : min;
    if (c.ratio >= need) continue;
    add({rule: 'low-contrast', keys: [t.key], elements: [{key: t.key, text: t.text.slice(0, 60)}], rect: bounds(t.rects), severe: c.ratio < 3,
      measured: {ratio: c.ratio, needs: need, text: c.fg, background: c.bg, large: !!c.large,
        how: `it measures ${+c.ratio.toFixed(4)}:1 (${c.fg} on ${c.bg}) where ${c.large ? 'large ' : ''}text needs ${need}:1`}});
  }
}


// ---------------------------------------------------------------------------------------------------------------
// Pairs: a text and the element beside it (icon → label, checkbox → text, avatar → name, value → chevron).

const visibleBoxes = (snap) => {
  const m = new Map();
  for (const t of snap.texts || []) if (t.rects?.length) m.set(t.key, bounds(t.rects));
  for (const i of snap.icons || []) m.set(i.key, i.box || i.ink || i.rect);
  return m;
};

const ICONS = (snap) => new Map((snap.icons || []).map((i) => [i.key, i]));
const name = (e, ic) => `${e.key} ${e.text || ''} ${ic?.name || ''}`;

/** What one side of a pair is: text, icon, checkbox, avatar or chevron; null for anything else. */
function pairKind(e, vis, ic) {
  if (e.role === 'staticText') return 'text';
  if (['switch', 'toggle'].includes(e.role)) return 'checkbox';
  const n = name(e, ic);
  const vw = w(vis), vh = h(vis);
  if (/check|tick|radio/i.test(n) && Math.max(vw, vh) <= 32) return 'checkbox';
  if (!ic && e.role !== 'image') return null;
  if (/chevron|disclosure|forward|arrow\.right|›/i.test(n)) return 'chevron';
  if (/avatar|profile|photo|person|initials/i.test(n) || (Math.abs(vw - vh) <= 2 && vw >= 28 && vw <= 64 && e.role === 'image')) return 'avatar';
  if (Math.max(vw, vh) <= 40) return 'icon';
  return null;
}

/** Every text-and-neighbour pair in one render, with its visible gap (ink to ink). */
export function pairGaps(snap) {
  const els = (snap.elements || []).filter((e) => !ignores(e.ignore, 'inconsistent-pair-gap'));
  const vis = visibleBoxes(snap), icons = ICONS(snap);
  const items = els.map((e) => {
    const v = vis.get(e.key) || e.rect;
    return {e, v, kind: pairKind(e, v, icons.get(e.key))};
  }).filter((x) => x.kind && w(x.v) > 0 && h(x.v) > 0);
  const out = [];
  for (const a of items) {
    const row = (b) => Math.min(a.v.bottom, b.v.bottom) - Math.max(a.v.top, b.v.top) >= 0.5 * Math.min(h(a.v), h(b.v), 24);
    const right = items.filter((b) => b !== a && row(b) && b.v.left >= a.v.right - 0.5 && b.v.left - a.v.right <= 40)
      .sort((x, y) => x.v.left - y.v.left)[0];
    if (!right) continue;
    // Nothing else may sit between them.
    if (els.some((c) => c !== a.e && c !== right.e && c.rect.left >= a.v.right - 0.5 && c.rect.right <= right.v.left + 0.5 &&
      Math.min(c.rect.bottom, a.v.bottom) > Math.max(c.rect.top, a.v.top))) continue;
    const kinds = [a.kind, right.kind];
    if (!kinds.includes('text') || kinds[0] === kinds[1]) continue;
    if (a.kind === 'chevron' || right.kind === 'avatar') continue; // chevrons end a row; avatars start one
    out.push({kind: `${a.kind} → ${right.kind}`, gap: right.v.left - a.v.right, a: a.e, b: right.e, rect: a.e.rect,
      screen: snap.state?.id || snap.screen});
  }
  return out;
}

/**
 * The usual gap for each kind of pair across every render given (all screens), when most pairs agree within
 * `tol`: {kind: {gap, count, of, screens}}. Each pair (by screen and keys) counts once, at its most common gap.
 */
export function pairNorms(snaps, tol = 1) {
  const seen = new Map();
  for (const s of snaps) for (const p of pairGaps(s)) {
    const id = `${p.kind}|${p.screen}|${p.a.key}|${p.b.key}`;
    if (!seen.has(id)) seen.set(id, {kind: p.kind, screen: p.screen, gaps: []});
    seen.get(id).gaps.push(p.gap);
  }
  const byKind = new Map();
  for (const v of seen.values()) {
    const gs = v.gaps.slice().sort((x, y) => x - y);
    const g = gs[Math.floor(gs.length / 2)];
    if (!byKind.has(v.kind)) byKind.set(v.kind, []);
    byKind.get(v.kind).push({gap: g, screen: v.screen});
  }
  const norms = {};
  for (const [kind, list] of byKind) {
    if (list.length < 3) continue;
    let best = null;
    for (const c of list) {
      const near = list.filter((x) => Math.abs(x.gap - c.gap) <= tol);
      if (!best || near.length > best.length) best = near;
    }
    if (best.length < 2 || best.length * 2 <= list.length) continue;
    const gs = best.map((x) => x.gap).sort((x, y) => x - y);
    norms[kind] = {gap: r1(gs[Math.floor(gs.length / 2)]), count: best.length, of: list.length, screens: new Set(list.map((x) => x.screen)).size};
  }
  return norms;
}

function pairGapFindings(snap, add, options) {
  const norms = options.pairNorms || pairNorms([snap], options.pairTolerance ?? 1);
  const tol = options.pairTolerance ?? 1;
  for (const p of pairGaps(snap)) {
    const n = norms[p.kind];
    if (!n || Math.abs(p.gap - n.gap) <= tol) continue;
    const where = n.screens > 1 ? `${n.count} of ${n.of} ${p.kind} pairs on ${n.screens} screens` : `${n.count} of ${n.of} ${p.kind} pairs on this screen`;
    add({rule: 'inconsistent-pair-gap', keys: [p.a.key, p.b.key],
      elements: [{key: p.a.key, text: (p.a.text || p.a.role).slice(0, 60)}, {key: p.b.key, text: (p.b.text || p.b.role).slice(0, 60)}], rect: p.rect,
      group: {kind: 'pair', name: p.kind, keys: [p.a.key, p.b.key]},
      measured: {gap: r1(p.gap), usualGap: n.gap, pair: p.kind, usedBy: where,
        how: `the ${p.kind} gap is ${r1(p.gap)} pt where ${where} use ${n.gap} pt`}});
  }
}

// ---------------------------------------------------------------------------------------------------------------
// A tap target's padding that takes space in the layout: the visible gap to a neighbour becomes the declared gap
// (the space between the two frames) plus the invisible padding around the glyph.

function tapPaddingInLayout(snap, els, add, options) {
  const vis = visibleBoxes(snap), icons = ICONS(snap);
  const min = options.minPadding ?? 4;
  const controls = els.filter((e) => ['button', 'link'].includes(e.role) && icons.has(e.key) && !ignores(e.ignore, 'tap-padding-in-layout'));
  const flagged = [];
  for (const e of controls) {
    const v = vis.get(e.key);
    if (!v || !inside(v, e.rect)) continue;
    let worst = null;
    for (const side of ['right', 'left']) {
      const pad = side === 'right' ? e.rect.right - v.right : v.left - e.rect.left;
      if (pad < min) continue;
      // The nearest neighbour by what is drawn, on that side and in the same row.
      const vb = (n) => vis.get(n.key) || n.rect;
      const others = els.filter((n) => n !== e && Math.min(n.rect.bottom, e.rect.bottom) - Math.max(n.rect.top, e.rect.top) >= 1 &&
        (side === 'right' ? vb(n).left >= v.right - 0.5 && vb(n).left - v.right <= 64 : vb(n).right <= v.left + 0.5 && v.left - vb(n).right <= 64));
      const n = others.sort((x, y) => side === 'right' ? vb(x).left - vb(y).left : vb(y).right - vb(x).right)[0];
      if (!n) continue;
      const nv = vb(n);
      const declared = side === 'right' ? n.rect.left - e.rect.right : e.rect.left - n.rect.right;
      const visible = side === 'right' ? nv.left - v.right : v.left - nv.right;
      if (declared < -0.5 || visible - declared < min) continue;
      if (!worst || visible - declared > worst.extra) worst = {side, pad, n, declared, visible, extra: visible - declared};
    }
    if (worst) flagged.push({e, v, ...worst});
  }
  // One finding per row of controls: the row's first control names it, and every control is listed.
  const rows = [];
  for (const f of flagged.sort((a, b) => a.e.rect.left - b.e.rect.left)) {
    const cy = (f.e.rect.top + f.e.rect.bottom) / 2;
    const row = rows.find((r) => Math.abs(r.cy - cy) <= 4);
    if (row) row.items.push(f); else rows.push({cy, items: [f]});
  }
  for (const {items} of rows) {
    const f = items.reduce((a, b) => (b.extra > a.extra ? b : a));
    const first = items[0];
    const names = items.map((i) => i.e.text || i.e.key);
    add({rule: 'tap-padding-in-layout', keys: items.map((i) => i.e.key), elements: items.map((i) => ({key: i.e.key, text: i.e.text || 'button'})),
      rect: first.e.rect, group: {kind: 'row', name: `the row of ${items.length} control${items.length > 1 ? 's' : ''} (${names.join(', ')})`, keys: items.map((i) => i.e.key)},
      measured: {hitBox: `${r1(w(f.e.rect))} × ${r1(h(f.e.rect))}`, visibleBox: `${r1(w(f.v))} × ${r1(h(f.v))}`, padding: r1(f.pad),
        declaredGap: r1(f.declared), visibleGap: r1(f.visible), side: f.side,
        how: `${items.length > 1 ? `in the row ${names.join(', ')}, ` : ''}a ${r1(w(f.e.rect))} × ${r1(h(f.e.rect))} pt hit area around a ${r1(w(f.v))} × ${r1(h(f.v))} pt glyph takes space in the layout, so the visible gap to "${(f.n.text || f.n.key).slice(0, 30)}" is ${r1(f.visible)} pt where the frames are ${r1(f.declared)} pt apart`}});
  }
}
