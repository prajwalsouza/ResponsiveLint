#!/usr/bin/env node
// responsivelint <url | folder> [options]
// responsivelint replay report.json [base-url] [options]
// responsivelint android <snapshots-dir> [options]
// responsivelint ios <snapshots-dir | result.xcresult> [options]
import {writeFile, mkdir, readFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {RULES} from '../src/core/analyze.js';
import {terminalReport, htmlReport} from '../src/cli/report.js';
// The browser runner needs Playwright; it is loaded only for web checks, so the Android and iOS reports work without it.
const check = async (...a) => (await import('../src/cli/run.js')).check(...a);
const replay = async (...a) => (await import('../src/cli/replay.js')).replay(...a);
import {readSnapshots, analyzeAndroid} from '../src/android/analyze.js';
import {androidTerminalReport, androidHtmlReport} from '../src/android/report.js';
import {analyzeIOS, readSnapshots as readIOS} from '../src/ios/analyze.js';
import {iosTerminalReport, iosHtmlReport} from '../src/ios/report.js';

const HELP = `responsivelint <url | folder> [options]
responsivelint replay report.json [base-url] [options]
responsivelint android <snapshots-dir> [--json file] [--html file] [--only …] [--skip …] [--strict]
responsivelint ios <snapshots-dir | result.xcresult> [--json file] [--html file] [--spacing-scale 0,4,8,…] [--strict]

Catch layout mistakes on websites, Android and iPhone before users see them.
On websites, try different widths, open menus and make text bigger. Use --step 1
for every whole-pixel width in the range. Android tests supply each screen.
iPhone UI tests can try taps. Add --html report.html to see likely mistakes,
screenshots when available and what to try. Check each suggestion yourself.

Website checks and report options:

  --mode quick|normal|aggressive   effort (default normal: 320–1920 px every 48 px, up to 8 extra states)
  --only text,overflow,…           rule packs or rules to check (packs: text, overlap, visibility, overflow, sweep, stress, scroll, spacing, icons, touch, insets, alignment, tokens, contrast)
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

iPhone and iPad (iOS 17 or newer):
  Run the UI test on a device or simulator. The in-app helper adds sizes in Debug
  and does nothing in Release. The capture-app.sh script needs a connected iPhone.
  ios <dir | result.xcresult>      read a snapshot folder or an Xcode test result (with Xcode, an .xcresult
                                   is exported into <name>-responsivelint first); sizes in pt, Dynamic Type sizes
  --spacing-scale 0,4,8,12,16      allowed gaps in points (built-in scale gives notes, custom scale gives warnings)
  --min-tap-target 44              smallest tap target in pt
  --min-contrast 4.5               smallest contrast ratio for text (3 for large text: --min-large-contrast)
  --icon-tolerance 1               minimum size tolerance in pt (also allows 10% of median size)
  --pair-tolerance 1               how far gaps of one kind of pair (icon → text, …) may differ (pt)
`;

const args = process.argv.slice(2);
if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(HELP); process.exit(0); }
const opt = {storage: {}};
let target = null, replayFile = null, base = null, androidDir = null, iosDir = null;
function invalid(message) { console.error(message + '.'); process.exit(2); }
function required(name, value) {
  if (!value?.trim() || value.startsWith('--')) invalid(name + ' needs a value');
  return value;
}
function numeric(name, value) {
  const n = Number(value);
  const decimal = ['--spacing-scale', '--min-tap-target', '--min-contrast', '--min-large-contrast', '--icon-tolerance', '--pair-tolerance', '--text-sizes'].includes(name);
  const positive = ['--budget', '--fix-limit', '--from', '--to', '--step', '--text-sizes', '--min-tap-target', '--min-contrast', '--min-large-contrast'].includes(name);
  if (!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()) || !Number.isFinite(n) || (!decimal && !Number.isSafeInteger(n)) || (positive ? n <= 0 : n < 0))
    invalid(name + ' needs a ' + (decimal ? 'number' : 'whole number') + (positive ? ' above 0' : ' of 0 or more'));
  return n;
}
let fixFile = null;
const command = args[0];
if (['ios', 'android', 'replay', 'fix'].includes(command)) {
  args.shift();
  const file = required(command, args.shift());
  if (command === 'ios') iosDir = file;
  if (command === 'android') androidDir = file;
  if (command === 'replay') replayFile = file;
  if (command === 'fix') fixFile = file;
}
// --fix=suggest is the same as --fix suggest.
for (let i = args.length - 1; i >= 0; i--) { const m = /^(--fix|--approvals|--fix-root)=(.*)$/.exec(args[i]); if (m) args.splice(i, 1, m[1], m[2]); }
for (let i = 0; i < args.length; i++) {
  const a = args[i], v = () => required(a, args[++i]);
  if (!a.startsWith('--')) {
    if (replayFile && !base) base = a;
    else if (!target && !replayFile && !iosDir && !androidDir && !fixFile) target = a;
    else invalid('Unexpected argument ' + a);
    continue;
  }
  switch (a) {
    case '--mode': opt.mode = v(); if (!['quick', 'normal', 'aggressive'].includes(opt.mode)) invalid('--mode takes quick, normal or aggressive'); break;
    case '--only': opt.only = v().split(','); break;
    case '--skip': opt.skip = v().split(','); break;
    case '--from': opt.from = numeric(a, v()); break;
    case '--to': opt.to = numeric(a, v()); break;
    case '--step': opt.step = numeric(a, v()); break;
    case '--states': opt.states = numeric(a, v()); break;
    case '--json': opt.json = v(); break;
    case '--html': opt.html = v(); break;
    case '--evidence': opt.evidence = numeric(a, v()); break;
    case '--min-confidence': opt.minConfidence = v(); if (!['high', 'medium', 'low'].includes(opt.minConfidence)) invalid('--min-confidence takes high, medium or low'); break;
    case '--strict': opt.strict = true; break;
    case '--allow-remote': opt.allowRemote = true; break;
    case '--wait': opt.wait = numeric(a, v()); break;
    case '--click-wait': opt.clickWait = numeric(a, v()); break;
    case '--click-timeout': opt.clickTimeout = numeric(a, v()); break;
    case '--pace': opt.pace = numeric(a, v()); break;
    case '--replay': opt.replay = true; break;
    case '--no-stress': opt.stress = false; break;
    case '--stress': opt.stress = true; break;
    case '--text-sizes': opt.textSizes = v().split(',').map((x) => numeric(a, x)); break;
    case '--locales': opt.locales = v().split(','); break;
    case '--stress-states': opt.stressStates = numeric(a, v()); break;
    case '--combine': opt.combine = v(); if (!['one', 'pairs', 'all', 'smart'].includes(opt.combine)) invalid('--combine takes one, pairs, all or smart'); break;
    case '--budget': opt.budget = numeric(a, v()); break;
    case '--pool': opt.pool = v(); break;
    case '--seed': opt.seed = numeric(a, v()); break;
    case '--compare-modes': opt.compareModes = true; break;
    case '--spacing-scale': opt.spacingScale = v().split(',').map((x) => numeric(a, x)); break;
    case '--min-tap-target': opt.minTapTarget = numeric(a, v()); break;
    case '--min-contrast': opt.minContrast = numeric(a, v()); break;
    case '--min-large-contrast': opt.minLargeContrast = numeric(a, v()); break;
    case '--icon-tolerance': opt.iconTolerance = numeric(a, v()); break;
    case '--pair-tolerance': opt.pairTolerance = numeric(a, v()); break;
    case '--fix': opt.fix = v(); if (!['suggest', 'approve', 'auto'].includes(opt.fix)) invalid('--fix takes suggest, approve or auto'); break;
    case '--approvals': opt.approvals = v(); break;
    case '--fix-root': opt.fixRoot = v(); break;
    case '--fix-out': opt.fixOut = v(); break;
    case '--fix-limit': opt.fixLimit = numeric(a, v()); break;
    case '--fix-force': opt.fixForce = true; break;
    case '--route': opt.route = v(); break;
    case '--storage': { const s = v(); const k = s.indexOf('='); if (k < 1) invalid('--storage needs key=value'); opt.storage[s.slice(0, k)] = s.slice(k + 1); break; }
    default: invalid('Unknown option ' + a);
  }
}
if (!target && !iosDir && !androidDir && !fixFile && !replayFile) invalid('Give a URL or folder to check');
const filters = new Set(['overlap', ...Object.keys(RULES), ...Object.values(RULES).map((rule) => rule.pack)]);
for (const key of ['only', 'skip']) {
  if (opt[key]?.some((rule) => !filters.has(rule))) invalid('--' + key + ' needs known rule or group names');
}
if (opt.from > opt.to) invalid('--from must be at most --to');
if (!Object.keys(opt.storage).length) delete opt.storage;
if (opt.html && opt.evidence == null) opt.evidence = 12;

async function stepThrough(report) {
  const n = report.findings.length;
  if (!n) { process.stderr.write('Nothing to replay: the report has no findings.\n'); return; }
  process.stderr.write(`Replaying ${n} finding${n === 1 ? '' : 's'} in a visible browser. Use Next and Previous in the bar, or the arrow keys; close the bar or the window to stop.\n`);
  const session = await replay(report, {...opt, base, onStep: (s) => process.stderr.write(`  ${s.index + 1} of ${n}: ${s.finding.title} at ${s.finding.replay.width} px${s.note ? ` (${s.note})` : ''}\n`)});
  await session.done;
}

let rejected = 0;
function rejectSnapshot(file, reason) {
  process.stderr.write(`Skipped ${file} (${reason})\n`);
  rejected++;
}
try {
  if (iosDir) {
    let dir = iosDir.replace(/\/$/, '');
    if (dir.endsWith('.xcresult')) {
      const {exportSnapshots} = await import('../src/ios/xcresult.js');
      const out = dir.replace(/\.xcresult$/, '-responsivelint');
      const n = await exportSnapshots(dir, out);
      process.stderr.write(`Exported ${n} ResponsiveLint files from ${dir} to ${out}\n`);
      dir = out;
    }
    const snaps = await readIOS(dir, rejectSnapshot);
    if (rejected) console.error(`Rejected ${rejected} snapshot file(s).`);
    if (!snaps.length) { console.error(`No ResponsiveLint snapshots in ${iosDir}. Run the UI test that calls ResponsiveLint.sweep first.`); process.exit(2); }
    const report = analyzeIOS(snaps, opt);
    report.rejected = rejected;
    console.log(iosTerminalReport(report));
    for (const [file, body] of [[opt.json, async () => JSON.stringify(report, null, 2)], [opt.html, () => iosHtmlReport(report, dir)]]) {
      if (!file) continue;
      await mkdir(dirname(file), {recursive: true});
      await writeFile(file, await body());
      process.stderr.write(`Wrote ${file}\n`);
    }
    process.exit(report.findings.some((f) => f.severity === 'error' || (opt.strict && f.severity === 'warning')) ? 1 : 0);
  }
  if (androidDir) {
    const snaps = await readSnapshots(androidDir, rejectSnapshot);
    if (rejected) console.error(`Rejected ${rejected} snapshot file(s).`);
    if (!snaps.length) { console.error(`No ResponsiveLint snapshots in ${androidDir}. Run the Robolectric tests that call ResponsiveLint.sweep first.`); process.exit(2); }
    const report = analyzeAndroid(snaps, opt);
    report.rejected = rejected;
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
