#!/usr/bin/env node
// responsivelint <url | folder> [options]
// responsivelint replay report.json [base-url] [options]
// responsivelint android <snapshots-dir> [options]
import {writeFile, mkdir, readFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {check} from '../src/cli/run.js';
import {terminalReport, htmlReport} from '../src/cli/report.js';
import {replay} from '../src/cli/replay.js';
import {readSnapshots, analyzeAndroid} from '../src/android/analyze.js';
import {androidTerminalReport, androidHtmlReport} from '../src/android/report.js';

const HELP = `responsivelint <url | folder> [options]
responsivelint replay report.json [base-url] [options]
responsivelint android <snapshots-dir> [--json file] [--html file] [--only …] [--skip …] [--strict]

Checks a page at every width and in every state it can reach, and reports where the layout breaks.

  --mode quick|normal|aggressive   effort (default normal: 320–1920 px every 48 px, up to 8 states)
  --only text,overflow,…           rule packs or rules to check (text, overlap, visibility, overflow, sweep)
  --skip sweep,…                   rule packs or rules to leave out
  --from 320 --to 1920 --step 48   the widths to sweep
  --states 8                       how many discovered states to check (0 = default state only)
  --route '#/settings'             start from this path or hash route of the target
  --storage key=value              set a localStorage value before loading (repeatable)
  --json file   --html file        also write a JSON or HTML report
  --evidence 12                    screenshots for the first N findings (HTML report)
  --min-confidence high|medium     hide less certain findings
  --strict                         exit with status 1 on warnings as well as errors
  --allow-remote                   allow a host that is not local or a test host

Timing, for slow or rate-limited apps (milliseconds):
  --wait 300                       pause after the page loads
  --click-wait 300                 pause after each click, once the network is quiet (up to 5 s)
  --click-timeout 3000             how long to wait for a control to appear before giving up
  --pace 0                         least time between page loads and clicks

Stress (on in normal and aggressive mode): what breaks only with larger or longer text
  --no-stress, --stress             turn the stress sweep off or on
  --text-sizes 125,150,200          browser text sizes to try (percent)
  --locales de,fi                   real languages to try when the page links them (hreflang) or answers Accept-Language
  --stress-states 3                 how many discovered states to stress besides the default
  --combine one                     how changes are combined: one (each on its own, the default), pairs (every
                                    pair of changes together at least once), all (every combination: slow) or
                                    smart (screen each change, then spend a budget where problems are likely)
  --budget N                        renders for --combine smart (default: as many as --combine one takes)
  --pool file.json                  with pairs, all or smart: save every rendered combination, for
                                    scripts/bench-combine.mjs

Fix (off by default; a separate module, loaded only with --fix):
  --fix suggest                    verify a fix for each finding in ResponsiveLint's own copy of the page and write
                                   it as a patch with before/after screenshots (.responsivelint/fixes); change nothing
  --fix approve                    the same, then show each patch and apply only the ones you approve
  --approvals file.json            with approve: apply the finding ids listed in the file, without asking
  --fix auto                       apply every verified patch (needs a clean git tree, or --fix-force; backups first)
  --fix-root folder                the source folder, when the target is a dev server
  fix report.json --fix suggest    the same on a saved JSON report, without checking again

Replay:
  --replay                         after the check, step through the findings in a visible browser
  replay report.json [base-url]    step through a saved JSON report; base-url moves it to another server

Android, no device:
  android <snapshots-dir>          report on the snapshots the Kotlin library wrote from Robolectric tests
                                   (sizes in dp; swept along width and font scale, light and dark)
  --compare-modes                  also show how each --combine mode would have done on these renders
                                   (the Kotlin sweep renders every combination; it is fast enough)
`;

const args = process.argv.slice(2);
if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(HELP); process.exit(0); }
const opt = {storage: {}};
let target = null, replayFile = null, base = null, androidDir = null;
if (args[0] === 'android') { args.shift(); androidDir = args.shift(); if (!androidDir) { console.error(`android needs the snapshots folder\n\n${HELP}`); process.exit(2); } }
if (args[0] === 'replay') { args.shift(); replayFile = args.shift(); if (!replayFile) { console.error(`replay needs a JSON report\n\n${HELP}`); process.exit(2); } }
let fixFile = null;
if (args[0] === 'fix') { args.shift(); fixFile = args.shift(); if (!fixFile) { console.error(`fix needs a JSON report\n\n${HELP}`); process.exit(2); } }
// --fix=suggest is the same as --fix suggest.
for (let i = args.length - 1; i >= 0; i--) { const m = /^(--fix|--approvals|--fix-root)=(.*)$/.exec(args[i]); if (m) args.splice(i, 1, m[1], m[2]); }
for (let i = 0; i < args.length; i++) {
  const a = args[i], v = () => args[++i];
  if (!a.startsWith('--')) { target = a; continue; }
  switch (a) {
    case '--mode': opt.mode = v(); break;
    case '--only': opt.only = v().split(','); break;
    case '--skip': opt.skip = v().split(','); break;
    case '--from': opt.from = +v(); break;
    case '--to': opt.to = +v(); break;
    case '--step': opt.step = +v(); break;
    case '--states': opt.states = +v(); break;
    case '--json': opt.json = v(); break;
    case '--html': opt.html = v(); break;
    case '--evidence': opt.evidence = +v(); break;
    case '--min-confidence': opt.minConfidence = v(); break;
    case '--strict': opt.strict = true; break;
    case '--allow-remote': opt.allowRemote = true; break;
    case '--wait': opt.wait = ms(a, v()); break;
    case '--click-wait': opt.clickWait = ms(a, v()); break;
    case '--click-timeout': opt.clickTimeout = ms(a, v()); break;
    case '--pace': opt.pace = ms(a, v()); break;
    case '--replay': opt.replay = true; break;
    case '--no-stress': opt.stress = false; break;
    case '--stress': opt.stress = true; break;
    case '--text-sizes': opt.textSizes = v().split(',').map(Number); break;
    case '--locales': opt.locales = v().split(','); break;
    case '--stress-states': opt.stressStates = +v(); break;
    case '--combine': opt.combine = v(); if (!['one', 'pairs', 'all', 'smart'].includes(opt.combine)) { console.error(`--combine takes one, pairs, all or smart`); process.exit(2); } break;
    case '--budget': opt.budget = +v(); break;
    case '--pool': opt.pool = v(); break;
    case '--seed': opt.seed = +v(); break;
    case '--compare-modes': opt.compareModes = true; break;
    case '--fix': opt.fix = v(); if (!['suggest', 'approve', 'auto'].includes(opt.fix)) { console.error('--fix takes suggest, approve or auto'); process.exit(2); } break;
    case '--approvals': opt.approvals = v(); break;
    case '--fix-root': opt.fixRoot = v(); break;
    case '--fix-out': opt.fixOut = v(); break;
    case '--fix-limit': opt.fixLimit = +v(); break;
    case '--fix-force': opt.fixForce = true; break;
    case '--route': opt.route = v(); break;
    case '--storage': { const s = v(); const k = s.indexOf('='); opt.storage[s.slice(0, k)] = s.slice(k + 1); break; }
    default: console.error(`Unknown option ${a}\n\n${HELP}`); process.exit(2);
  }
}
function ms(name, value) {
  const n = Number(value);
  if (value == null || !Number.isFinite(n) || n < 0) { console.error(`${name} needs a number of milliseconds`); process.exit(2); }
  return n;
}
if (!Object.keys(opt.storage).length) delete opt.storage;
if (opt.html && opt.evidence == null) opt.evidence = 12;

async function stepThrough(report) {
  const n = report.findings.length;
  if (!n) { process.stderr.write('Nothing to replay: the report has no findings.\n'); return; }
  process.stderr.write(`Replaying ${n} finding${n === 1 ? '' : 's'} in a visible browser. Use Next and Previous in the bar, or the arrow keys; close the bar or the window to stop.\n`);
  const session = await replay(report, {...opt, base, onStep: (s) => process.stderr.write(`  ${s.index + 1} of ${n}: ${s.finding.title} at ${s.finding.replay.width} px${s.note ? ` (${s.note})` : ''}\n`)});
  await session.done;
}

try {
  if (androidDir) {
    const snaps = await readSnapshots(androidDir);
    if (!snaps.length) { console.error(`No ResponsiveLint snapshots in ${androidDir}. Run the Robolectric tests that call ResponsiveLint.sweep first.`); process.exit(2); }
    const report = analyzeAndroid(snaps, opt);
    console.log(androidTerminalReport(report));
    if (opt.compareModes) {
      const {bench, table} = await import('../src/core/bench.js');
      const {androidPool} = await import('../src/android/analyze.js');
      console.log('\nHow each --combine mode would do on these renders (every combination was rendered, so "all" is the truth):\n');
      console.log(table(await bench(androidPool(snaps), {seeds: 3})));
    }
    for (const [file, body] of [[opt.json, async () => JSON.stringify(report, null, 2)], [opt.html, () => androidHtmlReport(report, androidDir)]]) {
      if (!file) continue;
      await mkdir(dirname(file), {recursive: true});
      await writeFile(file, await body());
      process.stderr.write(`Wrote ${file}\n`);
    }
    process.exit(report.findings.some((f) => f.severity === 'error' || (opt.strict && f.severity === 'warning')) ? 1 : 0);
  }
  // The fixer is a separate module, loaded only when asked for.
  const fix = async (report) => {
    const {runFix} = await import('../src/fix/index.js');
    await runFix(report, {mode: opt.fix || 'suggest', approvals: opt.approvals, root: opt.fixRoot, out: opt.fixOut, limit: opt.fixLimit, force: opt.fixForce, log: (s) => process.stderr.write(s + '\n')});
  };
  if (fixFile) {
    await fix(JSON.parse(await readFile(fixFile, 'utf8')));
    process.exit(0);
  }
  if (replayFile) {
    const report = JSON.parse(await readFile(replayFile, 'utf8'));
    await stepThrough(report);
    process.exit(0);
  }
  const report = await check(target, {...opt, log: (s) => process.stderr.write(s + '\n')});
  console.log(terminalReport(report));
  for (const [file, body] of [[opt.json, () => JSON.stringify(report, null, 2)], [opt.html, () => htmlReport(report)]]) {
    if (!file) continue;
    await mkdir(dirname(file), {recursive: true});
    await writeFile(file, body());
    process.stderr.write(`Wrote ${file}\n`);
  }
  if (opt.replay) await stepThrough(report);
  if (opt.fix) await fix(report);
  const bad = report.findings.filter((f) => f.severity === 'error' || (opt.strict && f.severity === 'warning'));
  process.exit(bad.length ? 1 : 0);
} catch (e) {
  if (e.message.startsWith("browserType.launch: Executable doesn't exist")) {
    console.error('ResponsiveLint could not find Chromium. Run: npx playwright install chromium');
  } else {
    console.error(e.message);
  }
  process.exit(2);
}
