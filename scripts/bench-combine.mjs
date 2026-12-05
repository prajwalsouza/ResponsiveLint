#!/usr/bin/env node
// Compare the --combine modes on a pool where every combination was rendered.
//   node scripts/bench-combine.mjs --android <snapshot dir>     (Android: every render the Kotlin sweep wrote)
//   node scripts/bench-combine.mjs --pool <pool.json>           (web: written by --combine all --pool <file>)
import {readFile} from 'node:fs/promises';
import {readSnapshots, androidPool} from '../src/android/analyze.js';
import {bench, table} from '../src/core/bench.js';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
let space;
if (opt('--android')) space = androidPool(await readSnapshots(opt('--android')), {warnings: args.includes('--warnings')});
else if (opt('--pool')) space = JSON.parse(await readFile(opt('--pool'), 'utf8'));
else { console.error('Usage: bench-combine.mjs --android <dir> | --pool <file> [--seeds 5] [--budgets 100,200] [--warnings] [--json]'); process.exit(2); }
const t0 = Date.now();
const rows = await bench(space, {seeds: +(opt('--seeds') || 5), budgets: opt('--budgets') ? opt('--budgets').split(',').map(Number) : undefined});
console.log(table(rows));
console.log(`\n${space.pool.length} renders in the pool; ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
if (args.includes('--json')) console.log(JSON.stringify(rows));
