// Stress findings: what breaks only after a variant (larger text, text spacing, longer text, more items) and
// not with the page as it is. Pure: the runner sweeps each variant and hands the snapshots here.
import {analyze, selected, RULES, skillFor} from './analyze.js';
import {mergeRepeated} from './merge.js';

/**
 * The variant families. grade: 'warning' for growth that real use produces, 'info' for the extreme.
 * order: lower is more believable; a finding is reported at its most believable variant.
 */
export const FAMILIES = {
  'larger-text': {title: 'Breaks at a larger text size', unit: 'text size'},
  'text-spacing': {title: 'Breaks with wider text spacing', unit: 'WCAG 1.4.12 text spacing'},
  'longer-text': {title: 'Breaks with longer text', unit: 'growth'},
  'more-items': {title: 'Breaks with more items', unit: 'items'},
  'combined-stress': {title: 'Breaks only when changes combine', unit: 'changes'},
};

/**
 * The stress axes for --combine pairs, all and smart: one axis per family, so a point holds at most one change
 * from each (150% text and German, but not German and pseudo-text). Level 0 is "no change". cost orders the
 * levels by how believable they are; chain and rank say which level is a harsher version of which.
 */
export function stressAxes(variants) {
  const fam = (f) => variants.filter((v) => v.family === f);
  const axes = [];
  const text = fam('larger-text').sort((a, b) => a.textSize - b.textSize);
  if (text.length) axes.push({name: 'text', kind: 'stress', base: 0, levels: [{id: 'none'}, ...text.map((v, i) => ({id: v.id, variant: v, chain: 'larger', rank: v.textSize, cost: i + 1}))]});
  const spacing = fam('text-spacing');
  if (spacing.length) axes.push({name: 'spacing', kind: 'stress', base: 0, levels: [{id: 'none'}, ...spacing.map((v) => ({id: v.id, variant: v, chain: 'spacing', rank: 1, cost: 1}))]});
  const longer = fam('longer-text');
  if (longer.length) axes.push({name: 'longer', kind: 'stress', base: 0, levels: [{id: 'none'}, ...longer.map((v) => {
    const chain = v.apply === 'pseudo' ? 'pseudo' : v.apply === 'siblings' ? 'siblings' : v.id;
    const extreme = v.level === 'extreme' || v.double;
    return {id: v.id, variant: v, chain, rank: extreme ? 2 : 1, cost: (v.grade === 'info' ? 3 : 0) + (v.apply === 'siblings' ? 2 : 1)};
  })]});
  const items = fam('more-items');
  if (items.length) axes.push({name: 'items', kind: 'stress', base: 0, levels: [{id: 'none'}, ...items.map((v) => {
    const n = v.count;
    // No items is an empty state, not a harsher single item: separate chains.
    return n <= 1 ? {id: v.id, variant: v, chain: v.id, rank: 1, cost: 2 - n} : n <= 5 ? {id: v.id, variant: v, chain: 'few', rank: 1, cost: 1} : {id: v.id, variant: v, chain: 'more', rank: n, cost: n >= 200 ? 2 : 1};
  })]});
  return axes;
}

/** The variant for one point: its changes, applied together. One change is that change's own variant. */
export function comboVariant(axes, point) {
  const parts = [];
  axes.forEach((a, i) => { if (a.kind === 'stress' && point[i] !== (a.base ?? 0)) parts.push(a.levels[point[i]].variant); });
  if (!parts.length) return null;
  if (parts.length === 1) return parts[0];
  const cost = axes.reduce((s, a, i) => s + (a.kind === 'stress' && point[i] !== (a.base ?? 0) ? a.levels[point[i]].cost ?? 1 : 0), 0);
  const v = {id: parts.map((p) => p.id).join('+'), family: 'combined-stress', parts, grade: parts.some((p) => p.grade === 'info') ? 'info' : 'warning',
    label: parts.map((p) => p.label).join(' + '), amount: parts.map((p) => p.amount).join(' + '), order: parts.length * 100 + cost};
  for (const p of parts) { if (p.textSize) v.textSize = p.textSize; if (p.headers) v.headers = p.headers; if (p.href) v.href = p.href; }
  return v;
}

/** The web variants, in order of how believable they are within each family. */
export function webVariants(options = {}) {
  const sizes = options.textSizes || [125, 150, 200];
  const v = [];
  for (const s of sizes) v.push({id: 'text-' + s, family: 'larger-text', grade: 'warning', label: s + '% text', amount: s + '%', order: s, textSize: s});
  if (options.textSpacing !== false) v.push({id: 'spacing', family: 'text-spacing', grade: 'warning', label: 'text spacing', amount: 'line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em, paragraphs 2em', order: 1, apply: 'textSpacing'});
  if (options.longerText !== false) {
    v.push({id: 'pseudo', family: 'longer-text', grade: 'warning', label: 'pseudo-translated text', amount: 'translation growth', order: 1, apply: 'pseudo', level: 'normal'});
    v.push({id: 'siblings', family: 'longer-text', grade: 'warning', label: "each item with its longest sibling's text", amount: "longest sibling's text", order: 2, apply: 'siblings'});
    v.push({id: 'pseudo-extreme', family: 'longer-text', grade: 'info', label: 'pseudo-translated text, doubled growth', amount: 'double translation growth', order: 3, apply: 'pseudo', level: 'extreme'});
    v.push({id: 'siblings-double', family: 'longer-text', grade: 'info', label: "longest sibling's text, twice", amount: "longest sibling's text twice", order: 4, apply: 'siblings', double: true});
  }
  if (options.moreItems !== false) {
    // Lists hold whatever the data holds: none, one, a few, many. Fewer than now first, then more.
    const counts = options.itemCounts || [0, 1, 3, 50, 500];
    // Emptying a list in the page skips the app's own empty-state logic, so 0 items is only a note.
    counts.forEach((n, i) => v.push({id: 'items-' + n, family: 'more-items', grade: n === 0 ? 'info' : 'warning', label: `${n} item${n === 1 ? '' : 's'} in each list`, amount: `${n} item${n === 1 ? '' : 's'}`, order: i, apply: 'items', count: n}));
  }
  return v;
}

const key = (state, width, f) => `${state}|${width}|${f.rule}|${f.keys.join('+')}`;

/**
 * baseline: the normal snapshots. runs: [{variant, snapshots}]. Point findings already present in the
 * baseline at the same state and width are dropped, so only what the variant causes is left.
 */
export function stressFindings(baseline, runs, options = {}) {
  const allWidths = [...new Set(runs.flatMap((r) => r.snapshots).map((s) => s.width))].sort((a, b) => a - b);
  const seen = new Set();
  // With more items, a clone of an item that already had the problem sits at another position: compare
  // without item positions.
  const anyPos = (f) => f.rule + '|' + f.keys.map((k) => k.replace(/nth-child\(\d+\)/g, 'nth-child(*)')).join('+');
  const seenAnyPos = new Set();
  for (const s of baseline) for (const f of s.findings) { seen.add(key(s.state.id, s.width, f)); seenAnyPos.add(s.state.id + '|' + s.width + '|' + anyPos(f)); }
  const best = new Map();
  for (const {variant, snapshots} of runs) {
    const fresh = snapshots.map((s) => ({...s, measures: [], findings: s.findings.filter((f) => !f.ignore?.includes(variant.family) && !seen.has(key(s.state.id, s.width, f)) &&
      !(variant.family === 'more-items' && seenAnyPos.has(s.state.id + '|' + s.width + '|' + anyPos(f))))}));
    const {findings} = analyze(fresh, {skip: ['sweep']});
    for (const f of findings) {
      const id = variant.family + '|' + f.rule + '|' + f.elements.map((e) => e.key).join('+');
      const prev = best.get(id);
      const rank = (x) => (x.variant.grade === 'warning' ? 0 : 1) * 100000 + x.variant.order;
      if (!prev || rank({variant}) < rank(prev)) best.set(id, {variant, f, growth: snapshots.flatMap((s) => s.growth || []).find((g) => f.elements.some((e) => g.key === e.key))?.growth});
    }
  }
  // A combination is reported only for what no single change causes.
  const single = new Set([...best.values()].filter((x) => x.variant.family !== 'combined-stress').map((x) => x.f.rule + '|' + x.f.elements.map((e) => e.key).join('+')));
  const out = [];
  for (const {variant, f, growth} of best.values()) {
    if (variant.family === 'combined-stress' && single.has(f.rule + '|' + f.elements.map((e) => e.key).join('+'))) continue;
    const fam = FAMILIES[variant.family];
    const amount = variant.family === 'longer-text' && growth ? growth : variant.amount;
    out.push({...f, id: f.id + variant.id.replace(/\W/g, ''), rule: variant.family, underlying: f.rule, pack: 'stress', confidence: RULES[variant.family].confidence,
      // A label that was whole and is now clamped or ellipsized is the problem, even though an ellipsis on its
      // own is only a note.
      severity: variant.grade === 'info' ? 'info' : 'warning',
      title: `${fam.title}: ${f.title.charAt(0).toLowerCase()}${f.title.slice(1)}`,
      variant: {id: variant.id, label: variant.label, amount},
      why: `With ${variant.label}${amount && amount !== variant.amount ? ` (${amount} here)` : ''}, ${f.why.charAt(0).toLowerCase()}${f.why.slice(1)} With the page's own text this does not happen.`,
      measured: {...(f.measured || {}), [fam.unit]: amount},
      tries: [RULES[variant.family].tries[0], ...f.tries], fix: RULES[variant.family].tries[0],
      skill: skillFor(variant.family), guide: f.guide.replace(/[^/]+\.md$/, variant.family + '.md'),
      suppress: `data-rl-ignore="${variant.family}"`});
  }
  return mergeRepeated(out.filter((f) => selected(f, options)), allWidths);
}
