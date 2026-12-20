// Runs the command-line check on the fixtures. The planted page must produce every planted bug, each in the
// right place, and the clean page must produce nothing.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../src/cli/run.js';
import {existsSync} from 'node:fs';

const has = (r, rule, pred = () => true) => r.findings.some((f) => f.rule === rule && pred(f));
const inBand = (f, lo, hi) => f.widths.every((w) => w >= lo && w <= hi);

test('planted bugs are all found, each in its band or state', {timeout: 180000}, async () => {
  const r = await check('fixtures/planted');
  for (const f of r.findings) assert.ok(f.tries.length && existsSync(f.skill.file), 'finding ' + f.rule + ' points to its causes and fix skill');
  assert.ok(has(r, 'text-overlap', (f) => f.elements[0].text.includes('Northwind') && inBand(f, 320, 700)), 'nav over title below 700 px');
  assert.ok(has(r, 'text-overlap', (f) => f.states.every((s) => s.includes('Show details'))), 'overlap only after opening details');
  assert.ok(has(r, 'page-overflow', (f) => f.elements[0].key.includes('table') && inBand(f, 320, 520)), 'fixed-width table below 520 px');
  assert.ok(has(r, 'width-outlier', (f) => f.elements[0].text.startsWith('Citation style') && inBand(f, 900, 1040)), 'squashed label, self-comparison');
  assert.ok(has(r, 'squashed-text', (f) => f.elements[0].text.startsWith('Citation style')), 'squashed label, one word per line');
  assert.ok(has(r, 'clipped-text', (f) => f.elements[0].text.startsWith('Observing night')), 'clipped badge');
  assert.ok(has(r, 'hidden-control', (f) => f.elements[0].text === 'Tags'), 'transparent tab');
  assert.ok(has(r, 'disappears-in-band', (f) => f.elements[0].text === 'Contact' && inBand(f, 760, 840)), 'button hidden in a band');
  assert.ok(!r.findings.some((f) => (f.elements[0].text || '').startsWith('Footer text')), 'healthy text is never reported');
});

test('the clean page has no findings and its menu is found as a state', {timeout: 180000}, async () => {
  const r = await check('fixtures/clean');
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings.map((f) => f.rule + ' ' + f.elements[0].text)));
  assert.ok(r.states.some((s) => /Open menu/.test(s.label)), 'menu state discovered');
});

// Regression cases for false positives: sections skipped by
// content-visibility whose placeholders make their texts seem to collide, a menu hidden with visibility:
// hidden, and a narrow but readable column next to a sidebar. None is a bug.
test('tricky but correct layouts produce no findings', {timeout: 180000}, async () => {
  const r = await check('fixtures/tricky-clean');
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings.map((f) => f.rule + ' ' + f.elements[0].text + ' ' + f.bands)));
});

test('only local or test hosts are checked unless allowed', async () => {
  await assert.rejects(() => check('https://example.com/'), /only runs against local or test hosts/);
});

test('every rule points to a fix skill that exists, and lists causes to try', async () => {
  const {RULES, skillFor} = await import('../src/core/analyze.js');
  const {existsSync} = await import('node:fs');
  for (const rule of Object.keys(RULES)) {
    const sk = skillFor(rule);
    assert.notEqual(sk.name, 'responsivelint-fix', `${rule} has a focused fix skill`);
    assert.ok(existsSync(sk.file), `${sk.file} exists`);
    assert.ok(RULES[rule].tries.length >= 3, `${rule} lists at least three causes`);
  }
});

test('web icon tolerance reaches the browser and discovery skips external submit buttons', async (t) => {
  const {mkdtemp, writeFile, rm} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'rl-icons-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await writeFile(join(dir, 'index.html'), `
    <div style="display:flex;align-items:center;gap:12px">
      ${[20, 20, 20, 24].map((n) => `<svg width="${n}" height="${n}"><rect width="100%" height="100%"/></svg>`).join('')}
    </div>
    <form id="f" onsubmit="event.preventDefault();document.body.innerHTML='<h1>Changed</h1>'"></form>
    <button form="f">Next</button>`);
  const options = {widths: [390], stress: false, states: 1};
  const normal = await check(dir, options);
  assert.ok(has(normal, 'icon-size-inconsistency'));
  assert.equal(normal.states.length, 1);
  assert.ok(!has(await check(dir, {...options, iconTolerance: 5}), 'icon-size-inconsistency'));
});
