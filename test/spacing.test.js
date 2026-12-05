// Spacing: padding, alignment, rhythm and proximity, measured against the page's own structure. Each planted
// problem appears only below 600 px, so it is found in that band and nowhere else.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../src/cli/run.js';

let report;
before(async () => { report = await check('fixtures/spacing', {from: 320, to: 1280, step: 80, states: 0, stress: false}); });
const find = (rule, key) => report.findings.find((f) => f.rule === rule && f.elements[0].key === key);
const band = (f) => f.bands.length === 1 && f.bands[0][0] === 320 && f.bands[0][1] <= 600;

test('text that runs past its padding and edge, and a label off centre', () => {
  const pad = find('text-past-padding', '#badge');
  assert.ok(pad && band(pad), JSON.stringify(report.findings.map((f) => [f.rule, f.elements[0].key])));
  assert.equal(pad.severity, 'warning');
  assert.match(pad.why, /past the box's right edge/);
  const btn = find('off-center-text', '#btn');
  assert.ok(btn && band(btn));
});

test('an edge 3 px off the line its siblings share', () => {
  const f = find('near-miss-alignment', '#card-b');
  assert.ok(f && band(f));
  assert.equal(f.measured.off, 3);
});

test('one gap in a list that differs, and items closer than their own parts', () => {
  const gap = find('uneven-spacing', '#item-4');
  assert.ok(gap && band(gap));
  assert.deepEqual([gap.measured.gap, gap.measured.usual], [44, 16]);
  const prox = report.findings.find((f) => f.rule === 'proximity');
  assert.ok(prox && band(prox));
  assert.ok(prox.measured.between < prox.measured.inside);
});

test('nothing else, and nothing the page has at every width', () => {
  assert.equal(report.findings.length, 5, JSON.stringify(report.findings.map((f) => [f.rule, f.elements[0].key, f.bands])));
});
