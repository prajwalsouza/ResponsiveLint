#!/usr/bin/env node
// responsivelint <url | folder> [options]
// responsivelint replay report.json [base-url] [options]
import {writeFile, mkdir, readFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {check} from '../src/cli/run.js';
import {terminalReport, htmlReport} from '../src/cli/report.js';
import {replay} from '../src/cli/replay.js';

const HELP = `responsivelint <url | folder> [options]
responsivelint replay report.json [base-url] [options]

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

Replay:
  --replay                         after the check, step through the findings in a visible browser
  replay report.json [base-url]    step through a saved JSON report; base-url moves it to another server
`;

const args = process.argv.slice(2);
if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(HELP); process.exit(0); }
const opt = {storage: {}};
let target = null, replayFile = null, base = null;
if (args[0] === 'replay') { args.shift(); replayFile = args.shift(); if (!replayFile) { console.error(`replay needs a JSON report\n\n${HELP}`); process.exit(2); } }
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
