// --fix: recipes verified in ResponsiveLint's own copy of the page, written as patches; applied only when approved.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdtemp, cp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {check} from '../src/cli/run.js';

const opts = {from: 320, to: 1280, step: 160, states: 0, stress: false};
let report, res, runFix;
before(async () => {
  ({runFix} = await import('../src/fix/index.js'));
  report = await check('fixtures/fix', opts);
  res = await runFix(report, {mode: 'suggest', out: await mkdtemp(join(tmpdir(), 'rl-fix-'))});
});
const byRule = (rule) => res.proposals.find((p) => (p.underlying || p.rule) === rule);

test('suggest: each planted problem gets a verified patch on the source file, and nothing is changed', async () => {
  const note = byRule('clipped-text'), row = byRule('squashed-text'), over = byRule('page-overflow');
  assert.equal(note.status, 'verified'); assert.equal(note.fix.id, 'min-height-self');
  assert.match(note.patches[0].diff, /-  height: 26px;\n\+  min-height: 26px;/);
  assert.equal(note.patches[0].file, 'styles.css');
  assert.equal(row.status, 'verified'); assert.equal(row.fix.id, 'flex-wrap-parent');
  assert.match(row.patches[0].diff, /\+  flex-wrap: wrap;/);
  assert.equal(over.status, 'verified');
  assert.ok(over.patches.some((p) => /\+  max-width: 560px;/.test(p.diff)) && over.patches.some((p) => /\+  white-space: normal;/.test(p.diff)), 'both culprits');
  assert.ok(over.tried.some((t) => t.result === 'the finding remains'), 'a candidate that did not clear it was dropped');
  assert.match(await readFile('fixtures/fix/styles.css', 'utf8'), /  height: 26px;/, 'the source is untouched');
  assert.ok(note.screenshots.length === 2);
});

test('approve with an approvals file applies only the listed patches, with a backup, and the findings go', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rl-fix-site-'));
  await cp('fixtures/fix', dir, {recursive: true});
  const r = await check(dir, opts);
  const out = join(dir, '.out');
  const first = await runFix(r, {mode: 'suggest', out});
  const ids = first.proposals.filter((p) => p.status === 'verified' && (p.underlying || p.rule) !== 'page-overflow').map((p) => p.id);
  await writeFile(join(dir, 'approvals.json'), JSON.stringify({approve: ids}));
  const done = await runFix(r, {mode: 'approve', out, approvals: join(dir, 'approvals.json')});
  assert.equal(done.applied.filter((a) => a.applied).length, 2);
  const css = await readFile(join(dir, 'styles.css'), 'utf8');
  assert.match(css, /min-height: 26px/); assert.match(css, /flex-wrap: wrap/); assert.match(css, /width: 560px/, 'not approved, not applied');
  assert.match(await readFile(join(out, 'backup', 'styles.css'), 'utf8'), / height: 26px;/);
  const again = await check(dir, opts);
  assert.deepEqual(again.findings.map((f) => f.rule), ['page-overflow']);
  await rm(dir, {recursive: true, force: true});
});

test('the fixer is a separate module: the check, the core and the script tag never load it', async () => {
  for (const f of ['src/cli/run.js', 'src/core/index.js', 'src/index.js', 'dist/core.iife.js', 'dist/responsivelint.js']) {
    const text = await readFile(f, 'utf8').catch(() => '');
    assert.doesNotMatch(text, /fix\/(index|web)/, f);
  }
});
