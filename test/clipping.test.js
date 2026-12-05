// clipped-text both ways and in every form: overflow hidden, contain: paint, clip-path, scroll-only boxes with
// hidden scrollbars, text that spills out of a fixed-height box, and line clamps as notes. Only text counts.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../src/cli/run.js';
import {serveFolder} from '../src/cli/server.js';

let server, r;
const at = (id) => r.findings.find((f) => f.rule === 'clipped-text' && f.elements[0].key === '#' + id);
before(async () => { server = await serveFolder('.'); r = await check(server.url + 'fixtures/clipping/index.html', {from: 320, to: 1280, step: 192, states: 0, stress: false}); });
after(() => server.close());

test('text spilling out of a fixed-height visible box is found, vertically', () => {
  const f = at('spill');
  assert.ok(f); assert.equal(f.title, 'Text spills out of its box'); assert.equal(f.measured.cut, 'vertically'); assert.equal(f.severity, 'warning');
});
test('a small scroll box with a hidden scrollbar is a warning', () => {
  const f = at('scroll'); assert.ok(f); assert.equal(f.severity, 'warning'); assert.equal(f.measured.how, 'only by scrolling');
});
test('contain: paint and clip-path cut like overflow hidden, horizontally', () => {
  assert.equal(at('contain')?.measured.how, 'contain: paint');
  const f = at('inset'); assert.equal(f?.measured.how, 'clip-path'); assert.equal(f.measured.boxWidth, 200, 'measured against the inset box');
  assert.equal(f.measured.cut, 'horizontally');
});
test('a line clamp is a note at normal text', () => {
  const f = at('clamp'); assert.ok(f); assert.equal(f.severity, 'info'); assert.equal(f.measured.how, 'line clamp');
});
test('an image overflowing a hidden box is not a text cut', () => {
  assert.equal(at('image'), undefined);
});
