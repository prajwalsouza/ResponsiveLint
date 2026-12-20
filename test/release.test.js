import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {range} from '../src/cli/run.js';
import {exportSnapshots} from '../src/ios/xcresult.js';
import {stressFindings} from '../src/core/variants.js';
import {pointFindings} from '../src/core/rules.js';
import {analyzeAndroid} from '../src/android/analyze.js';

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'rl-check-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  return dir;
}
const cli = (...args) => spawnSync(process.execPath, ['bin/responsivelint.mjs', ...args], {encoding: 'utf8', timeout: 5000});
const state = {id: 'home', label: 'Home'};
const base = {format: 'responsivelint-snapshot/1', state, width: 360, height: 800, theme: 'light', texts: [], clips: [], controls: []};
const ios = {...base, platform: 'ios', contentSize: 'default'};
const android = {...base, platform: 'android', fontScale: 1};
const rect = {left: 0, top: 0, right: 20, bottom: 20};

test('width ranges reject unsafe steps and preserve the last width', () => {
  for (const step of [0, -1, 0.1, Infinity, NaN]) assert.throws(() => range(360, 320, step), /step/);
  assert.throws(() => range(400, 300, 10), /from/);
  assert.deepEqual(range(320, 400, 48), [320, 368, 400]);
});

test('bad numbers and missing values stop before any command runs', () => {
  const commands = [['.'], ['ios', '.'], ['android', '.'], ['fix', 'file'], ['replay', 'file']];
  const flags = 'step from to states evidence wait click-wait click-timeout pace text-sizes stress-states budget seed spacing-scale min-tap-target min-contrast min-large-contrast icon-tolerance pair-tolerance fix-limit'.split(' ');
  for (const [i, flag] of flags.entries()) {
    const r = cli(...commands[i % commands.length], '--' + flag, 'NaN');
    assert.equal(r.status, 2, flag);
    assert.match(r.stderr, new RegExp('^--' + flag + ' [^\\n]+\\n$'));
  }
  for (const args of [['--spacing-scale'], ['--step', '0'], ['--step', '0.5'], ['--text-sizes', '100,,200'],
    ['--pair-tolerance', '-1'], ['--states', '1.1'], ['--spacing-scale', '0,4,x'], ['--only', '--strict']]) {
    const r = cli('ios', '.', ...args);
    assert.equal(r.status, 2);
    assert.equal(r.stderr.trim().split('\n').length, 1);
    assert.ok(r.stderr.startsWith(args[0]));
  }
});

test('both native commands name and count rejected files and reject empty inputs', async (t) => {
  for (const [good, foreign] of [[ios, android], [android, ios]]) {
    const dir = await temp(t);
    await writeFile(join(dir, 'broken.json'), '{');
    await writeFile(join(dir, 'foreign.json'), JSON.stringify(foreign));
    await writeFile(join(dir, 'missing.json'), JSON.stringify({...good, state: null}));
    await writeFile(join(dir, 'bad-text.json'), JSON.stringify({...good, texts: [null]}));
    const r = cli(good.platform, dir);
    assert.equal(r.status, 2);
    for (const file of await readdir(dir)) assert.ok(r.stderr.includes(file), r.stderr);
    assert.match(r.stderr, /Rejected 4/);
    await writeFile(join(dir, 'legacy.json'), JSON.stringify(good));
    const mixed = cli(good.platform, dir, '--json', join(dir, 'report.out'));
    assert.equal(mixed.status, 0, mixed.stderr);
    const report = JSON.parse(await readFile(join(dir, 'report.out')));
    assert.equal(report.rejected, 4);
    assert.equal(report.renders, 1);
  }
});

test('xcresult export replaces its own files only after successful staging', async (t) => {
  const dir = await temp(t), out = join(dir, 'out');
  const path = process.env.PATH;
  t.after(() => { process.env.PATH = path; });
  process.env.PATH = dir + ':' + path;
  await writeFile(join(dir, 'xcrun'), `#!/bin/bash
set -eu
mkdir -p "$7"
echo data > "$7/raw"
if [[ $5 == fail ]]; then exit 1; fi
if [[ $5 == empty ]]; then echo '[]' > "$7/manifest.json"; exit 0; fi
echo '[{"attachments":[{"suggestedHumanReadableName":"rl__home__start__'"$5"'.json","exportedFileName":"raw"}]}]' > "$7/manifest.json"
`, {mode: 0o755});
  assert.equal(await exportSnapshots('first', out), 1);
  await assert.rejects(exportSnapshots('fail', out));
  await assert.rejects(exportSnapshots('empty', out), /no ResponsiveLint snapshots/);
  assert.equal(await readFile(join(out, 'home/start/first.json'), 'utf8'), 'data\n');
  await exportSnapshots('second', out);
  assert.deepEqual(await readdir(join(out, 'home/start')), ['second.json']);
  const other = join(dir, 'unmarked');
  await mkdir(join(other, '.attachments'), {recursive: true});
  await writeFile(join(other, '.attachments/keep'), 'mine');
  await assert.rejects(exportSnapshots('third', other), /marked/);
  assert.equal(await readFile(join(other, '.attachments/keep'), 'utf8'), 'mine');
  assert.deepEqual((await readdir(dir)).sort(), ['out', 'unmarked', 'xcrun']);
});

test('capture script asks for both themes and fails on zero renders', async (t) => {
  const dir = await temp(t);
  await writeFile(join(dir, 'xcrun'), `#!/bin/bash
if [[ $3 == process ]]; then echo "$DEVICECTL_CHILD_RL_THEME $DEVICECTL_CHILD_RL_HOST" >> "$OUT/themes"; exit 0; fi
exit 1
`, {mode: 0o755});
  await writeFile(join(dir, 'sleep'), '#!/bin/sh\nexit 0\n', {mode: 0o755});
  const r = spawnSync('bash', ['ios/scripts/capture-app.sh'], {encoding: 'utf8', env: {...process.env,
    PATH: dir + ':' + process.env.PATH, OUT: dir, DEVICE: 'fake', BUNDLE: 'fixture', WAIT: '0',
    CONTENT_SIZES: 'default', THEMES: 'light,dark', SIZES: '390x844'}});
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /0 renders/);
  assert.match(await readFile(join(dir, 'themes'), 'utf8'), /light .*;a=light\ndark .*;a=dark/);
});

test('stress filters and confidence use the final family', () => {
  const variant = {family: 'larger-text', id: 'big', label: 'large', amount: '150%', grade: 'warning', order: 0};
  const findings = [{rule: 'low-contrast', keys: ['a'], elements: [{key: 'a'}], measured: {ratio: 4}}];
  const run = (options, family = variant.family) => stressFindings([], [{variant: {...variant, family}, snapshots: [{state, width: 360, findings}]}], options);
  assert.equal(run({only: ['larger-text'], minConfidence: 'high'})[0].confidence, 'high');
  assert.deepEqual(run({skip: ['stress']}), []);
  assert.deepEqual(run({only: ['low-contrast']}), []);
  assert.deepEqual(run({minConfidence: 'high'}, 'longer-text'), []);
});

test('Android ignore markers follow clips, controls, overflow and variants', () => {
  const clip = {key: 't', text: 'Title', rect, clipsX: true, cut: true};
  const control = {key: 'b', text: 'Open', visible: false, rect};
  const culprit = {key: 'wide', right: 400, text: 'Wide'};
  const snap = (ignore) => ({...android, clips: [{...clip, ignore}], controls: [{...control, ignore}],
    overflow: {pageWidth: 400, viewport: 360, culprits: [{...culprit, ignore}]}});
  assert.equal(pointFindings(snap([])).findings.length, 3);
  assert.deepEqual(pointFindings(snap(['clipped-text', 'hidden-control', 'page-overflow'])).findings, []);
  assert.deepEqual(pointFindings(snap(['all'])).findings, []);
  const locale = (ignore) => analyzeAndroid([android, {...snap(ignore), locale: 'de'}]).findings;
  assert.equal(locale([]).length, 3);
  assert.deepEqual(locale(['longer-text']), []);
  const sweep = (ignore) => analyzeAndroid([320, 340, 360, 380, 400, 420].map((width) =>
    ({...android, width, controls: width === 360 ? [] : [{...control, visible: true, ignore}]}))).findings;
  assert.equal(sweep([])[0].rule, 'disappears-in-band');
  assert.deepEqual(sweep(['disappears-in-band']), []);
});
