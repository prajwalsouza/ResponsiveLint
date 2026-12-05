// Lists, more items and scroll edges: each planted problem is found, and only that.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../src/cli/run.js';
import {serveFolder} from '../src/cli/server.js';

let server, r;
const fades = (id) => r.findings.filter((f) => f.rule === 'scroll-fade' && f.elements[0].key === '#' + id).map((f) => f.measured.problem);
before(async () => {
  server = await serveFolder('.');
  r = await check(server.url + 'fixtures/lists/index.html', {from: 320, to: 1280, step: 192, states: 0, textSizes: [150], stressStates: 0});
});
after(() => server.close());

test('a white fade on a dark panel does not match its background', () => {
  const f = r.findings.find((x) => x.rule === 'scroll-fade' && /match/.test(x.measured.problem));
  assert.ok(f); assert.equal(f.measured.fadeColour, 'rgb(255, 255, 255)'); assert.equal(f.measured.background, 'rgb(30, 31, 36)');
});
test('a top fade that shows before scrolling, and a fade on a list that does not scroll', () => {
  assert.ok(fades('top-list').some((p) => /start/.test(p)), fades('top-list'));
  assert.deepEqual(fades('short-list'), ['shows although nothing scrolls']);
});
test('the last item stays under the fade at the end of the scroll', () => {
  assert.ok(r.findings.some((f) => f.rule === 'last-item-covered' && f.elements[0].text.startsWith('17:30')));
});
test('a chip row that neither wraps nor scrolls is one finding, not a cut label', () => {
  const f = r.findings.find((x) => x.rule === 'list-overflow');
  assert.equal(f?.elements[0].key, '#chips');
  assert.ok(!r.findings.some((x) => x.rule === 'clipped-text' && x.elements[0].key === '#chips'));
});
test('a fixed-height list breaks at 50 items and says so', () => {
  const f = r.findings.find((x) => x.rule === 'more-items' && x.underlying === 'text-overlap' && x.elements.some((e) => e.key === '#after'));
  assert.ok(f, JSON.stringify(r.findings.filter((x) => x.rule === 'more-items').map((x) => [x.variant.id, x.underlying])));
  assert.equal(f.variant.id, 'items-50');
});
test('an emptied list is only a note, because the app may show its own empty state', () => {
  for (const f of r.findings.filter((x) => x.underlying === 'empty-list')) assert.equal(f.severity, 'info');
});
