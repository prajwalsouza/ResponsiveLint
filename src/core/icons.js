// icon-size-inconsistency: icons that belong together (one row, toolbar or group, or one role repeated across
// the screen) should share the same rendered glyph box and the same optical weight. One icon drawn bigger,
// smaller, bolder or lighter than its siblings (a microphone larger than the #, @ and + beside it) reads as
// a mistake. Platform-neutral: it reads snap.icons (docs/snapshot-format.md), which the web, Android and iOS
// adapters fill.

/** Icons larger than this (in the snapshot's unit) are pictures, not icons. */
const MAX_ICON = 64;

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const r1 = (n) => Math.round(n * 10) / 10;
const dims = (r) => ({w: r.right - r.left, h: r.bottom - r.top, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2});
const ignores = (ignore, rule) => !!ignore && (Array.isArray(ignore) ? ignore.includes('all') || ignore.includes(rule) : ignore.has('all') || ignore.has(rule));
const pattern = (k) => k.replace(/nth-child\(\d+\)/g, 'nth-child(*)').replace(/\[\d+\]$/, '');

/**
 * The groups icons are compared in:
 *  - a row: icons whose centres share a line and that sit next to each other (a toolbar, an action row);
 *  - an explicit group: icons the adapter gave the same `group` (a parent container);
 *  - a repeated role: icons with the same `name` (the symbol or asset) or the same key pattern across the screen
 *    (the chevron of every row, the leading icon of every list item).
 */
export function iconGroups(icons) {
  const list = icons.filter((i) => { const d = dims(i.box || i.rect); return d.w > 2 && d.h > 2 && d.w <= MAX_ICON && d.h <= MAX_ICON; });
  const groups = [];
  // Rows.
  const sorted = [...list].sort((a, b) => dims(a.rect).cy - dims(b.rect).cy);
  const rows = [];
  for (const ic of sorted) {
    const d = dims(ic.rect);
    const row = rows.find((r) => Math.abs(r.cy - d.cy) <= Math.max(3, 0.3 * Math.min(r.h, d.h)));
    if (row) { row.items.push(ic); row.cy = median(row.items.map((x) => dims(x.rect).cy)); } else rows.push({cy: d.cy, h: d.h, items: [ic]});
  }
  for (const row of rows) {
    const items = row.items.sort((a, b) => a.rect.left - b.rect.left);
    // Split a line into runs of icons that sit near each other: two toolbars on one line are two groups.
    let run = [items[0]];
    const flush = () => { if (run.length >= 3) groups.push({kind: 'row', items: run}); };
    for (let i = 1; i < items.length; i++) {
      const gap = items[i].rect.left - items[i - 1].rect.right;
      const size = Math.max(dims(items[i].rect).w, dims(items[i - 1].rect).w);
      if (gap <= Math.max(24, size)) run.push(items[i]); else { flush(); run = [items[i]]; }
    }
    flush();
    // A toolbar: three or more icons on the line in identical frames (one component, e.g. 48 × 48 buttons),
    // however far apart (a spacer between "#, @, +" and the microphone).
    const frame = (i) => `${Math.round(dims(i.rect).w)}x${Math.round(dims(i.rect).h)}`;
    const byFrame = new Map();
    for (const ic of items) { const k = frame(ic); if (!byFrame.has(k)) byFrame.set(k, []); byFrame.get(k).push(ic); }
    for (const same of byFrame.values()) if (same.length >= 3) groups.push({kind: 'row', items: same});
  }
  // Explicit groups and repeated roles.
  const by = (get, kind) => {
    const m = new Map();
    for (const ic of list) { const k = get(ic); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(ic); }
    for (const [k, items] of m) if (items.length >= 3) groups.push({kind, id: k, items});
  };
  by((i) => i.group, 'group');
  by((i) => i.name, 'repeated');
  by((i) => (/nth-child|\[\d+\]$/.test(i.key) ? pattern(i.key) : null), 'repeated');
  // The same set of icons found twice (a row that is also a group) is compared once.
  const seen = new Set();
  return groups.filter((g) => { const id = g.items.map((i) => i.key).sort().join('|'); if (seen.has(id)) return false; seen.add(id); return true; });
}

const groupName = (g) => {
  const names = g.items.map((i) => i.text || i.name || i.key.split('>').pop()).slice(0, 6).join(', ');
  return g.kind === 'row' ? `the row of ${g.items.length} icons (${names})` : g.kind === 'group' ? `the ${g.items.length} icons in ${g.id} (${names})` : `the ${g.items.length} icons repeated as ${g.items[0].name || pattern(g.items[0].key)}`;
};

/**
 * Visual size is what the eye compares: the larger side of the glyph's ink box (max(w, h)), with the ink box's
 * area as a second check for a glyph of the same height that is much heavier or lighter. The group's size is
 * the one most of its icons share (within max(tolerance, 10 %)); with no majority there is no reference to
 * call one icon the odd one out. Weight is a second, stricter signal: among icons of one size, strokes at least
 * half again as thick or thin as the group's, by a whole unit or more, on glyphs of 16 units or more (the stroke
 * read from pixels is an estimate that wanders on thin, small glyphs).
 * options.iconTolerance: the absolute floor of the tolerance, default 1 (pt on iOS, dp on Android, px on the web).
 */
export function iconFindings(snap, add, options = {}) {
  const icons = snap.icons || [];
  if (icons.length < 3) return;
  const floor = options.iconTolerance ?? snap.iconTolerance ?? 1;
  const reported = new Set();
  const unit = snap.unit || ({ios: 'pt', android: 'dp'})[snap.platform] || 'px';
  const box = (i) => dims(i.box || i.rect);
  const size = (i) => Math.max(box(i).w, box(i).h);
  const area = (i) => box(i).w * box(i).h;
  for (const g of iconGroups(icons)) {
    const tol = Math.max(floor, 0.1 * median(g.items.map(size)));
    let best = [];
    for (const a of g.items) {
      const same = g.items.filter((b) => Math.abs(size(a) - size(b)) <= tol);
      if (same.length > best.length) best = same;
    }
    const majority = best.length >= 2 && best.length > g.items.length / 2;
    if (!majority) continue;
    const usual = median(best.map(size)), usualArea = median(best.map(area));
    const usualW = median(best.map((i) => box(i).w)), usualH = median(best.map((i) => box(i).h));
    const strokes = best.filter((i) => i.stroke > 0).map((i) => i.stroke);
    const usualStroke = strokes.length >= 3 ? median(strokes) : null;
    for (const ic of g.items) {
      if (reported.has(ic.key) || ignores(ic.ignore, 'icon-size-inconsistency')) continue;
      const b = box(ic);
      const sizeOff = !best.includes(ic);
      const massOff = !sizeOff && usualArea > 0 && (area(ic) / usualArea > 2 || area(ic) / usualArea < 0.5);
      const weightOff = !sizeOff && !massOff && usualStroke && ic.stroke > 0 && size(ic) >= 16 && Math.abs(ic.stroke - usualStroke) >= 1 &&
        (ic.stroke / usualStroke >= 1.5 || ic.stroke / usualStroke <= 2 / 3);
      if (!sizeOff && !massOff && !weightOff) continue;
      reported.add(ic.key);
      const others = g.items.filter((x) => x !== ic);
      const bigger = sizeOff ? size(ic) > usual : area(ic) > usualArea;
      const how = sizeOff
        ? `its glyph is ${r1(size(ic))} ${unit} at its largest (${r1(b.w)} × ${r1(b.h)}) where ${best.length} of its group are ${r1(usual)} (${r1(usualW)} × ${r1(usualH)}): ${bigger ? 'bigger' : 'smaller'}`
        : massOff ? `its glyph covers ${r1(area(ic))} square ${unit} where ${best.length} of its group cover ${r1(usualArea)}: ${bigger ? 'heavier' : 'lighter'}`
        : `its strokes are ${r1(ic.stroke)} ${unit} thick where the group's are ${r1(usualStroke)}: ${ic.stroke > usualStroke ? 'bolder' : 'lighter'}`;
      add({rule: 'icon-size-inconsistency', keys: [ic.key], rect: ic.rect,
        elements: [{key: ic.key, text: ic.text || ic.name || ''}, ...others.slice(0, 1).map((o) => ({key: o.key, text: o.text || o.name || ''}))],
        group: {kind: g.kind, name: groupName(g), keys: g.items.map((i) => i.key)},
        measured: {box: `${r1(b.w)} × ${r1(b.h)}`, usualBox: `${r1(usualW)} × ${r1(usualH)}`, size: r1(size(ic)), usualSize: r1(usual),
          ...(ic.stroke > 0 ? {stroke: r1(ic.stroke)} : {}), ...(usualStroke ? {usualStroke: r1(usualStroke)} : {}), unit,
          kind: sizeOff ? 'size' : massOff ? 'mass' : 'weight', group: groupName(g), how}});
    }
  }
}
