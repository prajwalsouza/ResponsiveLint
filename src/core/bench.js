// Compare the --combine modes on a pool where every combination was rendered (the ground truth). Smart and
// random sampling look points up in the pool instead of rendering them, so the comparison is exact and fast.
// Every mode starts from the baseline (no change, every width and state), which is rendered anyway.
import {keyOf, onePoints, pairwise, smartSample, scoreSelection} from './combine.js';

export async function bench({axes, pool, stateAxis}, {seeds = 5, budgets} = {}) {
  const byKey = new Map(pool.map((e) => [keyOf(e.point), e]));
  const candidates = pool.map((e) => e.point);
  const isBase = (p) => axes.every((a, i) => a.kind !== 'stress' || p[i] === (a.base ?? 0));
  const known = pool.filter((e) => isBase(e.point));
  const sel = (points) => points.map((p) => byKey.get(keyOf(p)));
  const rows = [];
  const add = (mode, budget, scores) => {
    const avg = (k) => scores.reduce((s, x) => s + x[k], 0) / scores.length;
    const min = (k) => Math.min(...scores.map((x) => x[k]));
    rows.push({mode, renders: Math.round(avg('renders')), share: avg('renders') / pool.length, found: avg('found'), problems: scores[0].problems,
      recall: avg('recall'), worstRecall: min('recall'), exactTrigger: avg('exactTrigger'), believableRecall: avg('believableRecall'), believable: scores[0].believable, budget});
  };
  add('all', null, [scoreSelection(axes, pool, pool)]);
  const one = onePoints(axes, candidates);
  add('one', null, [scoreSelection(axes, pool, sel(one))]);
  const pairs = pairwise(axes, candidates, {include: known.map((e) => e.point)});
  add('pairs', null, [scoreSelection(axes, pool, sel(pairs))]);
  const extra = (n) => n - known.length;
  const list = budgets || [pairs.length, one.length, Math.round(pool.length * 0.1), Math.round(pool.length * 0.2)].filter((n) => n > known.length).sort((a, b) => a - b);
  for (const total of [...new Set(list)]) {
    const rnd = [], smart = [];
    for (let s = 1; s <= seeds; s++) {
      // Random: the baseline plus a uniform sample of the rest.
      let a = s * 9973;
      const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      const rest = pool.filter((e) => !isBase(e.point)).map((e) => [r(), e]).sort((x, y) => x[0] - y[0]).slice(0, extra(total)).map((x) => x[1]);
      rnd.push(scoreSelection(axes, pool, [...known, ...rest]));
      const out = await smartSample({axes, candidates, budget: extra(total), known, seed: s, stateAxis,
        evaluate: async (pts) => pts.map((p) => byKey.get(keyOf(p)).issues)});
      smart.push(scoreSelection(axes, pool, sel(out.all.map((x) => x.point))));
    }
    add('random', total, rnd);
    add('smart', total, smart);
  }
  return rows;
}

export function table(rows) {
  const pct = (x) => (x * 100).toFixed(0) + '%';
  const lines = ['| Mode | Renders | Share of all | Problems found | Worst seed | At mildest trigger | Believable found |', '|---|---|---|---|---|---|---|'];
  for (const r of rows) lines.push(`| ${r.mode}${r.budget ? ` (budget ${r.budget})` : ''} | ${r.renders} | ${pct(r.share)} | ${r.found.toFixed(1)} / ${r.problems} (${pct(r.recall)}) | ${pct(r.worstRecall)} | ${pct(r.exactTrigger)} | ${pct(r.believableRecall)} of ${r.believable} |`);
  return lines.join('\n');
}

