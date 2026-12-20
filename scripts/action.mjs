import {spawn} from 'node:child_process';
import {appendFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const {RL_DIR, RL_TARGET, RL_START, RL_WAIT, RL_SIZES, RL_FAIL, GITHUB_STEP_SUMMARY, GITHUB_OUTPUT} = process.env;

async function waitForSite(address, server) {
  const url = new URL(address);
  if (!['http:', 'https:'].includes(url.protocol) || !/^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/.test(url.hostname))
    throw new Error('Give a local or test address to wait-on.');
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (server && (server.exitCode !== null || server.signalCode)) throw new Error('The start command stopped before the site was ready.');
    const response = await fetch(url, {redirect: 'manual', signal: AbortSignal.timeout(2000)}).catch(() => null);
    await response?.body?.cancel();
    if (response && response.status < 400) return;
    await sleep(500);
  }
  throw new Error('The site did not respond within a minute.');
}

let server;
try {
  if (!RL_TARGET?.trim()) throw new Error('Give a target address or folder.');
  if (!['yes', 'no'].includes(RL_FAIL)) throw new Error('Set fail-on-findings to yes or no.');
  let widths;
  if (RL_SIZES) {
    widths = [...new Set(RL_SIZES.split(',').map(Number))].sort((a, b) => a - b);
    if (widths.some(w => !Number.isSafeInteger(w) || w < 1)) throw new Error('Give whole widths such as 360,720,1280.');
  }

  const require = createRequire(join(RL_DIR, 'package.json'));
  const {check, htmlReport} = await import(pathToFileURL(require.resolve('responsivelint')));
  if (RL_START) server = spawn('bash', ['-c', RL_START], {detached: true, stdio: 'inherit'});
  if (RL_WAIT || server) await waitForSite(RL_WAIT || RL_TARGET, server);

  const report = await check(RL_TARGET, {widths, evidence: 12});
  writeFileSync(join(RL_DIR, 'report.html'), htmlReport(report));
  const count = report.findings.length;
  const sizes = report.widths.length;
  const rules = new Map();
  for (const {rule} of report.findings) rules.set(rule, (rules.get(rule) || 0) + 1);
  const summary = [
    '## ResponsiveLint',
    '',
    `**${count} ${count === 1 ? 'finding' : 'findings'}** at ${sizes} screen ${sizes === 1 ? 'width' : 'widths'}.`,
    '',
    ...[...rules].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([rule, n]) => `- ${rule} (${n})`),
    '',
    'Download **responsivelint-report** and open `report.html` to see each finding.',
    ''
  ];
  appendFileSync(GITHUB_STEP_SUMMARY, summary.join('\n'));
  appendFileSync(GITHUB_OUTPUT, `findings=${count}\n`);
  if (count && RL_FAIL === 'yes') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  appendFileSync(GITHUB_STEP_SUMMARY, '## ResponsiveLint\n\nThe check could not finish. See the step log.\n');
  process.exitCode = 2;
} finally {
  if (server?.pid) {
    try { process.kill(-server.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
}
// A failed browser launch can leave the folder server listening.
process.exit(process.exitCode || 0);
