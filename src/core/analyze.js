// Turns many snapshots (one per state and width) into findings. Pure functions: no DOM, no Node APIs,
// so the command line and the script tag share them.

const REPO = 'https://github.com/prajwalsouza/ResponsiveLint/blob/main/';

/**
 * Fix skills: one Agent Skill per group of related problems, so an agent loads only the guide it needs.
 * Each finding names its skill by name, by path inside the package and by URL.
 */
export const FIX_SKILLS = {
  'responsivelint-fix-overlap': {title: 'Fix text drawn over other text', rules: ['text-overlap']},
  'responsivelint-fix-cramped-text': {title: 'Fix text that is squeezed or cut off', rules: ['squashed-text', 'clipped-text', 'width-outlier']},
  'responsivelint-fix-overflow': {title: 'Fix a page that scrolls sideways', rules: ['page-overflow']},
  'responsivelint-fix-controls': {title: 'Fix controls that are invisible or go missing', rules: ['hidden-control', 'disappears-in-band']},
};

export const skillFor = (rule) => {
  const name = Object.keys(FIX_SKILLS).find((k) => FIX_SKILLS[k].rules.includes(rule)) || 'responsivelint-fix';
  const file = `agents/skills/${name}/SKILL.md`;
  return {name, file, url: REPO + file};
};

// `tries` lists the usual causes, most likely first, each with the change that usually fixes it.
export const RULES = {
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
};
for (const r of Object.values(RULES)) r.fix = r.tries[0];

export const PACKS = ['text', 'overlap', 'visibility', 'overflow', 'sweep'];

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
  // Group by rule and elements: one finding per root cause, listing every width and state.
  const groups = new Map();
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
  const conf = {high: 0, medium: 1, low: 2};
  const out = [];
  for (const [id, g] of groups) {
    const meta = RULES[g.rule];
    if (options.only && !options.only.includes(meta.pack) && !options.only.includes(g.rule)) continue;
    if (options.skip && (options.skip.includes(meta.pack) || options.skip.includes(g.rule))) continue;
    let severity = meta.severity, confidence = meta.confidence;
    if (g.rule === 'clipped-text' && g.ellipsis) { severity = 'info'; }
    // A point finding at every width is usually by design; one that comes and goes is the bug.
    const ws = [...new Set(g.widths)].sort((a, b) => a - b);
    const tries = likelyTries(g, meta);
    out.push({
      id: fingerprint(id), rule: g.rule, pack: meta.pack, severity, confidence, title: meta.title,
      elements: g.elements, widths: ws, bands: bands(ws, allWidths), everyWidth: ws.length === allWidths.length,
      states: g.states.map((s) => s.label), measured: g.measured, expected: g.expected,
      why: meta.why, fix: tries[0], tries, guide: REPO + 'docs/rules/' + g.rule + '.md',
      skill: skillFor(g.rule),
      suppress: `data-rl-ignore="${g.rule}"`, instances: g.instances.slice(0, 50), goodWidth: g.goodWidth,
    });
  }
  if (options.minConfidence) out.splice(0, out.length, ...out.filter((f) => conf[f.confidence] <= conf[options.minConfidence]));
  out.sort((a, b) => order[a.severity] - order[b.severity] || conf[a.confidence] - conf[b.confidence] || b.widths.length - a.widths.length);
  return {widths: allWidths, findings: out};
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
  } else if (g.rule === 'clipped-text') {
    if (g.ellipsis) first(2, 'The cut is marked with an ellipsis, so it looks intended: make sure a title or tooltip gives the full text.');
    else if (m.contentWidth > m.boxWidth && !(m.contentHeight > m.boxHeight)) first(1);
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
