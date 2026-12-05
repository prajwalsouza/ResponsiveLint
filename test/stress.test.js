// Stress variants: larger text, WCAG text spacing and longer text. Only problems the page's own text does not
// cause are reported, each at its most believable variant, and replay repeats the variant.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../src/cli/run.js';
import {replay} from '../src/cli/replay.js';
import {serveFolder} from '../src/cli/server.js';
import {pseudoText, growthFor} from '../src/core/stress.js';

let server, report;
const find = (rule, underlying, text) => report.findings.find((f) => f.rule === rule && f.underlying === underlying && f.elements.some((e) => e.text.includes(text)));
before(async () => {
  server = await serveFolder('.');
  report = await check(server.url + 'fixtures/stress/index.html', {from: 320, to: 1280, step: 96, states: 0});
});
after(() => server.close());

test('the page as it is has no findings', () => {
  assert.deepEqual(report.findings.filter((f) => f.pack !== 'stress').map((f) => f.rule), []);
});

test('a rem-sized title overlaps its px-placed line at 150% text, not at 125%', () => {
  const f = find('larger-text', 'text-overlap', 'Updated today');
  assert.ok(f, JSON.stringify(report.findings.map((x) => [x.rule, x.underlying, x.variant?.amount])));
  assert.equal(f.variant.amount, '150%');
  assert.equal(f.severity, 'warning');
});

test('fixed-width tabs cut their labels with translation growth, and say how much', () => {
  const f = report.findings.find((x) => x.rule === 'longer-text' && x.underlying === 'clipped-text' && x.elements[0].key.includes('button'));
  assert.ok(f, 'tab finding');
  assert.equal(f.variant.id, 'pseudo');
  assert.match(f.variant.amount, /^\+\d+%$/);
  assert.ok(f.repeated >= 2, 'one finding for the tabs that are cut');
});

test("a list row breaks with its longest sibling's text, as a warning", () => {
  const f = report.findings.find((x) => x.rule === 'longer-text' && x.variant.id === 'siblings');
  assert.ok(f, JSON.stringify(report.findings.map((x) => [x.rule, x.underlying, x.variant?.id])));
  assert.equal(f.severity, 'warning');
  assert.ok(f.elements[0].key.includes('li'));
});

test('pseudo-translation grows by length and leaves numbers alone', () => {
  assert.equal(growthFor(4), 2); assert.equal(growthFor(15), 0.8); assert.equal(growthFor(100), 0.3); assert.equal(growthFor(15, 'extreme'), 1.6);
  const t = pseudoText('Settings');
  assert.ok(t.startsWith('[Š') && t.endsWith(']') && t.length >= 16, t);
});

test('replay repeats the variant: the title is shown overlapping at 150% text', {timeout: 60000}, async () => {
  const i = report.findings.findIndex((f) => f.rule === 'larger-text');
  const s = await replay({...report, findings: [report.findings[i]]}, {headless: true});
  try {
    await s.go(0);
    assert.equal(await s.page.evaluate(() => getComputedStyle(document.querySelector('h2')).fontSize), '30px');
  } finally { await s.close(); }
});

test('real translations: the German page is swept, and its cut button is credited to German', {timeout: 120000}, async () => {
  const r = await check(server.url + 'fixtures/locale/index.html', {from: 320, to: 1280, step: 192, states: 0});
  assert.deepEqual(r.stress.variants.filter((v) => v.id.startsWith('locale-')).map((v) => v.amount), ['German', 'Finnish']);
  const f = r.findings.find((x) => x.rule === 'longer-text' && x.elements[0].text === 'Unwiderruflich löschen');
  assert.ok(f, JSON.stringify(r.findings.map((x) => [x.rule, x.variant?.id, x.elements[0].text])));
  assert.equal(f.variant.amount, 'German');
  assert.ok(!r.findings.some((x) => x.variant?.id === 'locale-fi'), 'Finnish fits');
});
