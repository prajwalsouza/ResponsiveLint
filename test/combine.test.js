// --combine: one change at a time (default), every pair, every combination, and smart sampling.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../src/cli/replay.js';
import {check} from '../src/cli/run.js';
import {serveFolder} from '../src/cli/server.js';
import {allPoints, onePoints, pairwise, dominates, believability, smartSample, keyOf} from '../src/core/combine.js';
import {bench} from '../src/core/bench.js';

// A small space: 4 widths, 2 states, text size (3 levels), longer text (2 chains).
const axes = [
  {name: 'width', kind: 'width', levels: [{id: 1280}, {id: 960}, {id: 640}, {id: 320}]},
  {name: 'state', kind: 'category', levels: [{id: 'a'}, {id: 'b'}]},
  {name: 'text', kind: 'stress', base: 0, levels: [{id: 100}, {id: 150, chain: 'larger', rank: 150, cost: 1}, {id: 200, chain: 'larger', rank: 200, cost: 2}]},
  {name: 'longer', kind: 'stress', base: 0, levels: [{id: 'none'}, {id: 'pseudo', chain: 'pseudo', rank: 1, cost: 1}, {id: 'siblings', chain: 'siblings', rank: 1, cost: 2}]},
];

test('pairs: every pair of levels that occurs is covered, with far fewer points than every combination', () => {
  const all = allPoints(axes);
  const chosen = pairwise(axes, all);
  for (let i = 0; i < axes.length; i++) for (let j = i + 1; j < axes.length; j++)
    for (let a = 0; a < axes[i].levels.length; a++) for (let b = 0; b < axes[j].levels.length; b++)
      assert.ok(chosen.some((p) => p[i] === a && p[j] === b), `pair ${i}:${a} ${j}:${b}`);
  assert.ok(chosen.length < all.length / 3, `${chosen.length} of ${all.length}`);
});

test('one: each change on its own; dominance follows chains, not across them', () => {
  const one = onePoints(axes, allPoints(axes));
  assert.ok(one.every((p) => (p[2] ? 1 : 0) + (p[3] ? 1 : 0) <= 1));
  assert.ok(dominates(axes, [3, 0, 2, 1], [3, 0, 1, 0]), '200% + pseudo pushes harder than 150%');
  assert.ok(!dominates(axes, [3, 0, 0, 2], [3, 0, 0, 1]), 'siblings is not a harsher pseudo');
  assert.ok(!dominates(axes, [2, 0, 2, 1], [3, 0, 1, 0]), 'other width');
  assert.ok(believability(axes, [0, 0, 1, 0]) < believability(axes, [0, 0, 1, 1]), 'one change is more believable than two');
});

// A synthetic page: a label at 320 px in state a breaks with 150% text and pseudo-text together, never alone;
// its box fills by the same factors either way. Another breaks at 200% text alone at narrow widths.
const truth = (p) => {
  const out = [];
  const full = 0.5 * [1, 1.5, 1.8][p[2]] * [1, 1.4, 1.2][p[3]];
  if (p[1] === 0 && full > 1) out.push('a|clipped-text|#label');
  if (p[2] === 2 && p[0] >= 2) out.push(`${p[1] ? 'b' : 'a'}|broken-word|h1`);
  return {issues: out, pressure: p[1] === 0 ? {'#label': full} : {}};
};

test('smart: finds the problem only a combination causes, at its mildest trigger, within the default budget', async () => {
  const all = allPoints(axes);
  const known = all.filter((p) => !p[2] && !p[3]).map((p) => ({point: p, ...truth(p)}));
  const res = await smartSample({axes, candidates: all, known, budget: onePoints(axes, all).length - known.length, stateAxis: 1,
    evaluate: async (pts) => pts.map(truth)});
  const found = new Map();
  for (const {point, issues} of res.all) for (const i of issues) found.set(i, Math.min(found.get(i) ?? 1e9, believability(axes, point)));
  assert.equal(found.get('a|clipped-text|#label'), believability(axes, [3, 0, 1, 1]), 'found at 150% text + pseudo');
  assert.ok(found.has('a|broken-word|h1') && found.has('b|broken-word|h1'));
});

test('bench: compares the modes against the full pool', async () => {
  const pool = allPoints(axes).map((p) => ({point: p, issues: truth(p).issues}));
  const rows = await bench({axes, pool, stateAxis: 1}, {seeds: 2});
  const row = (m) => rows.find((r) => r.mode === m);
  assert.equal(row('all').recall, 1);
  assert.ok(row('one').recall < 1, 'one cannot see the combination');
  assert.ok(row('pairs').recall >= row('one').recall, 'pairs sees at least what one sees');
  assert.ok(rows.some((r) => r.mode === 'smart'));
});

let server;
before(async () => { server = await serveFolder('.'); });
after(() => server.close());
const opts = {from: 320, to: 1280, step: 320, states: 0, textSizes: [125, 150]};
const comboOf = (r) => r.findings.find((f) => f.rule === 'combined-stress' && f.elements[0].key === '#plant');

test('the planted label: one finds nothing, smart finds 150% text + pseudo-text at the same cost', async () => {
  const one = await check(server.url + 'fixtures/combine/index.html', {...opts, combine: 'one'});
  assert.deepEqual(one.findings.map((f) => f.rule), []);
  const smart = await check(server.url + 'fixtures/combine/index.html', {...opts, combine: 'smart'});
  const f = comboOf(smart);
  assert.ok(f, JSON.stringify(smart.findings.map((x) => [x.rule, x.variant?.label])));
  assert.equal(f.variant.label, '150% text + pseudo-translated text');
  assert.equal(f.underlying, 'clipped-text');
  assert.ok(smart.stress.renders <= one.stress.renders, `${smart.stress.renders} renders, one took ${one.stress.renders}`);
  assert.deepEqual(f.replay.variant.parts.map((p) => p.id), ['text-150', 'pseudo'], 'replay repeats both changes');
  assert.equal(f.replay.variant.textSize, 150);
  const session = await replay({...smart, findings: [f]}, {headless: true});
  try {
    assert.ok(await session.page.locator('#plant').evaluate((el) => el.scrollWidth > el.clientWidth),
      'the label only clips when replay applies both changes');
  } finally { await session.close(); }
});

test('pairs reports the planted label as a combination', async () => {
  const r = await check(server.url + 'fixtures/combine/index.html', {...opts, combine: 'pairs'});
  assert.ok(comboOf(r), JSON.stringify(r.findings.map((x) => [x.rule, x.variant?.label])));
});
