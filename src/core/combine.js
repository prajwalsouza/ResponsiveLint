// Combinations of stress changes. Pure: no browser, no device.
//
// A space is a list of axes. Each point picks one level per axis:
//   width     the window width (narrower is harsher)
//   category  something with no "harsher" side, such as the screen state
//   stress    a change with a base level (no change) and harsher levels along one or more chains,
//             such as text size (100 → 125 → 150 → 200) or longer text (none → pseudo → doubled pseudo)
//
// Modes: one (each change on its own, today's default), pairs (every pair of levels together at least once),
// all (every combination) and smart (a budget, spent where new problems or milder triggers are likely).

// How much a milder trigger is worth next to a new problem (tuned on the Rhypple Launcher's 2,420 renders).
const REFINE = 0.3;
export const COMBINE_MODES = ['one', 'pairs', 'all', 'smart'];

export const keyOf = (p) => p.join(',');

/** Every point of the space, keeping those `valid` accepts. */
export function allPoints(axes, valid = () => true) {
  const out = [];
  const p = new Array(axes.length);
  (function rec(i) {
    if (i === axes.length) { if (valid(p)) out.push([...p]); return; }
    for (let l = 0; l < axes[i].levels.length; l++) { p[i] = l; rec(i + 1); }
  })(0);
  return out;
}

const isStress = (a) => a.kind === 'stress';
const lvl = (a, i) => a.levels[i];

/** Stress axes moved off their base level, with a cost above 0 (a dark theme costs 0: it is not a stress). */
export function parts(axes, p) {
  let n = 0;
  axes.forEach((a, i) => { if (isStress(a) && p[i] !== (a.base ?? 0) && (lvl(a, p[i]).cost ?? 1) > 0) n++; });
  return n;
}

/** How hard a point pushes: fewer changes first, then milder ones. Lower is more believable. */
export function believability(axes, p) {
  let cost = 0;
  axes.forEach((a, i) => { if (isStress(a) && p[i] !== (a.base ?? 0)) cost += lvl(a, p[i]).cost ?? 1; });
  return parts(axes, p) * 100 + cost;
}

/** a pushes at least as hard as b on every stress axis, at the same width and category. */
export function dominates(axes, a, b) {
  for (let i = 0; i < axes.length; i++) {
    if (a[i] === b[i]) continue;
    const ax = axes[i];
    if (!isStress(ax)) return false;
    if (b[i] === (ax.base ?? 0)) continue;
    const la = lvl(ax, a[i]), lb = lvl(ax, b[i]);
    if (!(la.chain && la.chain === lb.chain && (la.rank ?? 0) >= (lb.rank ?? 0))) return false;
  }
  return true;
}

/** Points with at most one stress axis off its base: today's one-change-at-a-time sweep. */
export function onePoints(axes, candidates) {
  return candidates.filter((p) => axes.reduce((n, a, i) => n + (isStress(a) && p[i] !== (a.base ?? 0) ? 1 : 0), 0) <= 1);
}

function pairKeys(p) {
  const out = [];
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) out.push(i + ':' + p[i] + '|' + j + ':' + p[j]);
  return out;
}

/**
 * A covering set: every pair of levels that occurs among the candidates occurs together in at least one chosen
 * point. Greedy (each step takes the point that covers the most uncovered pairs; ties go to the more believable
 * point). `include` points are taken first, such as the baseline that is rendered anyway.
 */
export function pairwise(axes, candidates, {include = []} = {}) {
  const pk = candidates.map(pairKeys);
  const uncovered = new Set(pk.flat());
  const chosen = [];
  const taken = new Set();
  const take = (p) => { const k = keyOf(p); if (taken.has(k)) return; taken.add(k); chosen.push(p); for (const x of pairKeys(p)) uncovered.delete(x); };
  include.forEach(take);
  const bel = candidates.map((p) => believability(axes, p));
  while (uncovered.size) {
    let best = -1, bestN = 0;
    for (let c = 0; c < candidates.length; c++) {
      let n = 0;
      for (const x of pk[c]) if (uncovered.has(x)) n++;
      if (n > bestN || (n === bestN && n > 0 && bel[c] < bel[best])) { best = c; bestN = n; }
    }
    if (best < 0) break;
    take(candidates[best]);
  }
  return chosen;
}

/** One problem, wherever it shows: its state, rule and element (item positions ignored). */
export function issueKey(stateId, f, {withText = false} = {}) {
  const keys = (f.keys || (f.elements || []).map((e) => e.key)).map((k) => k.replace(/nth-child\(\d+\)/g, 'nth-child(*)')).join('+');
  // Android keys are paths, so different labels share a shape: their text tells them apart. (On the web the
  // text changes with longer-text variants, and keys are anchored on ids.)
  return stateId + '|' + f.rule + '|' + keys + (withText ? '|' + (f.elements || []).map((e) => (e.text || '').slice(0, 40)).join('+') : '');
}

// ---- smart sampling ----

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function gamma(r, k) {
  if (k < 1) return gamma(r, k + 1) * Math.pow(r(), 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { x = gauss(r); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
function beta(r, a, b) { const x = gamma(r, a); return x / (x + gamma(r, b)); }

/** 0 (mild) to 1 (harsh) for one level of one axis. */
function harshness(ax, l) {
  if (ax.kind === 'width') return ax.levels.length < 2 ? 0.5 : l / (ax.levels.length - 1);
  if (ax.kind !== 'stress') return 0.5;
  const max = Math.max(1, ...ax.levels.map((x) => x.cost ?? 1));
  return l === (ax.base ?? 0) ? 0 : (ax.levels[l].cost ?? 1) / max;
}

/** 0 (same) to 1 (far apart) between two points: the mean distance per axis. */
function distance(axes, a, b) {
  let d = 0;
  for (let i = 0; i < axes.length; i++) {
    if (a[i] === b[i]) continue;
    const ax = axes[i];
    if (ax.kind === 'width') d += Math.abs(a[i] - b[i]) / Math.max(1, ax.levels.length - 1);
    else if (ax.kind === 'stress') d += Math.min(1, Math.abs(harshness(ax, a[i]) - harshness(ax, b[i])) + 0.25);
    else d += 1;
  }
  return d / axes.length;
}

/**
 * Smart sampling: screen, then focus. Spends `budget` renders on the points most likely to matter.
 *
 * 1. Screen. Each change on its own (every stress level, with no other change) at a few widths in each state.
 * 2. Focus, a batch at a time. Each change has a Beta belief: "renders with this change showed a problem the
 *    page without changes does not have, k times out of n". Most changes break nothing, so the prior leans that
 *    way (effect sparsity). A point is worth:
 *    - the chance it shows something caused by its changes: the chance that at least one of them does, so a
 *      change that has broken something is combined with the others (weak effect heredity). Each round takes a
 *      Thompson sample of every belief, so a change that looked harmless still gets an occasional try.
 *      A point whose every change is matched or exceeded by a point already rendered at the same width and
 *      state is worth nothing here: stress rarely fixes a layout, so it can only show what was already seen.
 *    - milder triggers: for each problem seen so far, a point more believable than its mildest trigger is worth
 *      the gain in believability times the chance the problem shows there (a Beta belief whose evidence is every
 *      render so far, weighted by closeness). A point milder than one where the problem was absent is skipped.
 *
 * evaluate(points) → Promise<[issueKeys[]]>, one list per point. known: [{point, issues}] already rendered (the
 * baseline). Returns every point rendered, in order, and why it stopped.
 */
export async function smartSample({axes, candidates, evaluate, budget, known = [], batch = 8, seed = 1, stateAxis = -1, screenWidths = 3, onRound}) {
  const r = rng(seed);
  const groupOf = (p) => p.map((l, i) => (isStress(axes[i]) ? '*' : l)).join(',');
  const offBase = (p) => p.map((l, i) => (isStress(axes[i]) && l !== (axes[i].base ?? 0) ? i + ':' + l : null)).filter(Boolean);
  const evaluated = new Map(); // key → {point, issues}
  const byGroup = new Map();
  const baseOf = new Map(); // group → issues with no change
  const issues = new Map(); // key → {state, best, fails: [point], passes: [point]}
  const belief = new Map(); // 'axis:level' → [a, b]
  const level = (k) => { let c = belief.get(k); if (!c) { c = [1, 3]; belief.set(k, c); } return c; };
  const stateOf = (p) => (stateAxis >= 0 ? p[stateAxis] : 0);
  const wAxis = axes.findIndex((a) => a.kind === 'width');
  const order = [];
  // How full each clipping box is ({key: text size / box size}), when the renderer reports it.
  const basePressure = new Map(); // group → pressure with no change
  const factors = new Map(); // change → [{point, factor: {key: growth}}] from points with that change alone
  const cut = new Set(); // state + box already seen cutting its text: predicting it again finds nothing new
  function record(point, res) {
    const k = keyOf(point);
    if (evaluated.has(k)) return;
    const list = Array.isArray(res) ? res : res?.issues || [];
    const pressure = Array.isArray(res) ? null : res?.pressure || null;
    const set = new Set(list);
    const e = {point, issues: set};
    evaluated.set(k, e);
    order.push({point, issues: list});
    const g = groupOf(point);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(e);
    const changes = offBase(point);
    if (pressure) for (const key in pressure) if (pressure[key] > 1) cut.add(stateOf(point) + '|' + key);
    if (!changes.length) { baseOf.set(g, set); if (pressure) basePressure.set(g, pressure); }
    else {
      const bp = basePressure.get(g);
      if (changes.length === 1 && pressure && bp) {
        const factor = {};
        for (const key in pressure) if (bp[key] > 0) factor[key] = pressure[key] / bp[key];
        if (!factors.has(changes[0])) factors.set(changes[0], []);
        factors.get(changes[0]).push({point, factor});
      }
      const base = baseOf.get(g);
      const caused = base ? [...set].some((i) => !base.has(i)) : set.size > 0;
      for (const c of changes) level(c)[caused ? 0 : 1] += 1;
    }
    const b = believability(axes, point);
    for (const i of set) {
      let s = issues.get(i);
      if (!s) {
        s = {state: stateOf(point), best: b, fails: [], passes: []};
        for (const x of evaluated.values()) if (x !== e && stateOf(x.point) === s.state && !x.issues.has(i)) s.passes.push(x.point);
        issues.set(i, s);
      }
      s.fails.push(point);
      if (b < s.best) s.best = b;
    }
    for (const [i, s] of issues) if (!set.has(i) && s.state === stateOf(point)) s.passes.push(point);
  }
  for (const {point, issues: list, pressure} of known) record(point, {issues: list, pressure});
  // Text growth multiplies: a box 70% full with 150% text and 75% full with pseudo-text, each alone, is
  // predicted to overflow with both. The prediction for a point is its fullest box; 1 or more means a likely cut.
  const predict = (c) => {
    if (c.changes.length < 2) return {max: 0};
    const bp = basePressure.get(c.group);
    if (!bp) return {max: 0};
    const near = c.changes.map((ch) => {
      const list = (factors.get(ch) || []).filter((x) => stateOf(x.point) === c.state && x.point.every((l, i) => isStress(axes[i]) || i === wAxis || l === c.p[i]));
      if (!list.length) return null;
      return list.reduce((a, b) => (Math.abs(b.point[wAxis] - c.p[wAxis]) < Math.abs(a.point[wAxis] - c.p[wAxis]) ? b : a)).factor;
    });
    if (near.some((f) => !f)) return {max: 0};
    let max = 0, box = null;
    for (const key in bp) {
      if (cut.has(c.state + '|' + key)) continue;
      let r = bp[key];
      for (const f of near) r *= f[key] ?? 1;
      if (r > max) { max = r; box = key; }
    }
    return {max, box};
  };
  const pool = candidates.filter((p) => !evaluated.has(keyOf(p)));
  const info = pool.map((p) => ({p, key: keyOf(p), group: groupOf(p), changes: offBase(p), b: believability(axes, p), state: stateOf(p)}));
  let spent = 0, stopped = 'budget', rounds = 0;
  const run = async (pick) => {
    const results = await evaluate(pick);
    pick.forEach((p, i) => record(p, results[i] || []));
    spent += pick.length;
    onRound?.({round: ++rounds, spent, issues: issues.size});
  };

  // 1. Screen: each change alone at a few widths, narrowest first.
  const wi = axes.findIndex((a) => a.kind === 'width');
  const nw = wi >= 0 ? axes[wi].levels.length : 1;
  const ws = wi < 0 ? null : new Set(Array.from({length: Math.min(screenWidths, nw)}, (_, i) => nw - 1 - Math.round(i * (nw - 1) / Math.max(1, screenWidths - 1))));
  const screen = info.filter((c) => c.changes.length === 1 && (!ws || ws.has(c.p[wi])))
    .sort((x, y) => (wi >= 0 ? y.p[wi] - x.p[wi] : 0) || x.b - y.b);
  for (let i = 0; i < screen.length && spent < budget; i += batch) await run(screen.slice(i, Math.min(i + batch, i + budget - spent)).map((c) => c.p));

  // 2. Focus.
  while (spent < budget) {
    const draw = new Map();
    const theta = (k) => { let v = draw.get(k); if (v === undefined) { const c = level(k); v = beta(r, c[0], c[1]); draw.set(k, v); } return v; };
    const scored = [];
    for (const c of info) {
      if (evaluated.has(c.key)) continue;
      const same = byGroup.get(c.group) || [];
      let novelty = 0, box = null;
      if (!same.some((e) => dominates(axes, e.point, c.p))) {
        // Weak heredity: worth trying when any of its changes breaks things. (Strong heredity, the product, lost to
        // random sampling on a real site, where 200% text broke a few widths and every other problem needed it plus
        // a second change.) Two changes that each look harmless are left to the box-fullness prediction below.
        let none = 1;
        for (const k of c.changes) none *= 1 - theta(k);
        novelty = 1 - none;
        const pr = predict(c);
        const boost = pr.max >= 0.95 ? Math.min(1, 0.5 + (pr.max - 0.95) * 10) : 0;
        if (boost > novelty) { novelty = boost; box = c.state + '|' + pr.box; }
      }
      let refine = 0;
      for (const s of issues.values()) {
        if (s.state !== c.state || c.b >= s.best) continue;
        if (s.passes.some((y) => dominates(axes, y, c.p))) continue;
        let a = 0.5, z = 0.5;
        for (const f of s.fails) a += Math.exp(-8 * distance(axes, f, c.p));
        for (const y of s.passes) z += Math.exp(-8 * distance(axes, y, c.p));
        // One change fewer is the biggest step; a milder level of the same changes is half of one per step.
        const gain = (Math.floor(s.best / 100) > Math.floor(c.b / 100) ? 1 : Math.min(1, 0.5 * (s.best - c.b))) * REFINE;
        refine += gain * (a / (a + z));
      }
      const value = novelty + refine;
      if (value > 1e-3) scored.push({c, value, box, refine});
    }
    if (!scored.length) { stopped = 'converged'; break; }
    // Equal value: the more believable point first, so a problem is met at its mildest trigger.
    scored.sort((x, y) => y.value - x.value || x.c.b - y.c.b);
    const pick = [];
    const perGroup = new Map();
    const boxes = new Set();
    for (const s of scored) {
      if (pick.length >= Math.min(batch, budget - spent)) break;
      const n = perGroup.get(s.c.group) || 0;
      if (n >= 2) continue;
      // One render per predicted cut box per round: the others would most likely show the same cut.
      if (s.box && boxes.has(s.box) && s.refine < 0.5) continue;
      if (s.box) boxes.add(s.box);
      perGroup.set(s.c.group, n + 1);
      pick.push(s.c.p);
    }
    await run(pick);
  }
  return {rendered: order.slice(known.length), all: order, spent, stopped, issues: issues.size,
    beliefs: Object.fromEntries([...belief].map(([k, [a, b]]) => [k, +(a / (a + b)).toFixed(2)]))};
}

/**
 * Compare modes on a pool where every point was rendered (the ground truth from --combine all, or every
 * Android render). pool: [{point, issues}]. Returns, per mode, how many renders it took, the share of problems it
 * found, and the share it reported at their mildest trigger.
 */
export function scoreSelection(axes, pool, selected) {
  const truth = new Map();
  for (const {point, issues} of pool) for (const i of issues) { const b = believability(axes, point); if (!truth.has(i) || b < truth.get(i)) truth.set(i, b); }
  const found = new Map();
  for (const {point, issues} of selected) for (const i of issues) { const b = believability(axes, point); if (!found.has(i) || b < found.get(i)) found.set(i, b); }
  let exact = 0, believable = 0, believableFound = 0;
  for (const [i, b] of truth) {
    if (found.get(i) === b) exact++;
    if (b < 200) { believable++; if (found.has(i)) believableFound++; }
  }
  return {renders: selected.length, problems: truth.size, found: found.size, recall: found.size / Math.max(1, truth.size),
    exactTrigger: exact / Math.max(1, truth.size), believable, believableRecall: believableFound / Math.max(1, believable)};
}
