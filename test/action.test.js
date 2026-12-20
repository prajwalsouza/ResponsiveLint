import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const action = readFileSync('action.yml', 'utf8');
const command = action.match(/^ +run: (node .+)$/m)[1];
const inputs = [...action.matchAll(/^ +(RL_\w+): \$\{\{ inputs\.([\w-]+) \}\}$/gm)];

function run(t, options) {
  const dir = mkdtempSync(join(tmpdir(), 'rl action '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  // Stand in for the npm package so the action can run without a download or a browser.
  const pkg = join(dir, 'node_modules', 'responsivelint');
  mkdirSync(pkg, {recursive: true});
  writeFileSync(join(pkg, 'package.json'), '{"type":"module","main":"index.js"}');
  writeFileSync(join(pkg, 'index.js'), `
    export function check(target, {widths = [320]}) {
      if (target === 'missing') throw new Error('No such folder');
      return {target, widths, findings: target === 'clean' ? [] : [{rule: 'text-overlap'}]};
    }
    export function htmlReport({target, widths}) { return '<p>' + target + ' ' + widths + '</p>'; }
  `);
  const env = {...process.env, GITHUB_ACTION_PATH: process.cwd(), RL_DIR: dir,
    GITHUB_STEP_SUMMARY: join(dir, 'summary'), GITHUB_OUTPUT: join(dir, 'output')};
  for (const [, key, input] of inputs) env[key] = options[input] || '';
  const result = spawnSync('bash', ['-ec', command], {cwd: dir, env, encoding: 'utf8', timeout: 5000});
  assert.ifError(result.error);
  return {...result, read: name => readFileSync(join(dir, name), 'utf8')};
}

test('the action keeps inputs out of the shell and saves findings before failing', t => {
  for (const block of action.matchAll(/^ +run: (.*(?:\n        .*)*)/gm)) assert.doesNotMatch(block[1], /\$\{\{/);
  for (const fail of ['yes', 'no']) {
    const target = 'site $(echo hello)';
    const r = run(t, {target, sizes: '720, 360,720', 'fail-on-findings': fail});
    assert.equal(r.status, fail === 'yes' ? 1 : 0, r.stderr);
    assert.equal(r.read('report.html'), '<p>site $(echo hello) 360,720</p>');
    assert.match(r.read('summary'), /1 finding[\s\S]*text-overlap/);
    assert.equal(r.read('output'), 'findings=1\n');
  }
});

test('a clean page passes and check errors still fail when findings are allowed', t => {
  const clean = run(t, {target: 'clean', 'fail-on-findings': 'yes'});
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.read('output'), 'findings=0\n');
  for (const options of [{target: 'missing'}, {sizes: '320,0'}, {start: 'exit 1', 'wait-on': 'http://localhost:1'}]) {
    const r = run(t, {target: 'clean', 'fail-on-findings': 'no', ...options});
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.read('summary'), /could not finish/);
  }
});
