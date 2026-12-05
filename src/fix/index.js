// ResponsiveLint's fixer: off by default, and loaded only when --fix is given (the check and the script tag
// never import it). Platform recipes live apart: fix/web here, fix/android in the design (docs).
//
//   suggest  verify a fix for each finding and write it as a patch (plus before/after screenshots); touch nothing
//   approve  the same, then show each patch and apply only the approved ones (asked, or from an approvals file)
//   auto     the same, then apply every verified patch without asking (backups first)
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {fixWeb, applyPatches} from './web/index.js';

export const FIX_MODES = ['suggest', 'approve', 'auto'];

export async function runFix(report, options = {}) {
  const mode = options.mode || 'suggest';
  if (!FIX_MODES.includes(mode)) throw new Error(`--fix takes suggest, approve or auto.`);
  if (report.platform === 'android') throw new Error('Android source patches are not built yet: see docs/fix.md. Use the fix skills.');
  const log = options.log || (() => {});
  log(`Fix (${mode}): trying recipes on up to ${options.limit || 12} findings, each verified in ResponsiveLint's own copy of the page…`);
  const res = await fixWeb(report, options);
  const verified = res.proposals.filter((p) => p.status === 'verified');
  await writeFile(join(res.out, 'fixes.md'), summary(res));
  log(`Fix: ${verified.length} of ${res.proposals.length} findings have a verified fix. Patches, screenshots and fixes.md are in ${res.out}.`);
  if (mode === 'suggest' || !verified.length) return {...res, applied: []};
  const withFile = verified.filter((p) => p.patches.every((x) => x.file));
  if (!res.root) throw new Error('Applying needs the source folder: check a folder, or pass --fix-root <folder> for a dev server.');
  let chosen;
  if (mode === 'auto') {
    if (!options.force && dirty(res.root)) throw new Error(`${res.root} has uncommitted changes: commit or stash them first, or pass --fix-force (backups are written to ${join(res.out, 'backup')} either way).`);
    chosen = withFile;
  } else if (options.approvals) {
    const a = JSON.parse(await readFile(options.approvals, 'utf8'));
    const ids = new Set(Array.isArray(a) ? a : a.approve || []);
    chosen = withFile.filter((p) => ids.has(p.id));
  } else {
    chosen = [];
    const rl = createInterface({input: process.stdin, output: process.stderr});
    for (const p of withFile) {
      process.stderr.write(`\n${p.title} — ${p.element.key}${p.variant ? ` (with ${p.variant})` : ''}\n${p.fix.title}\n${p.patches.map((x) => x.diff).join('\n')}\n`);
      if (p.screenshots?.length) process.stderr.write(`Before and after: ${p.screenshots.join(', ')}\n`);
      if (/^y/i.test(await rl.question('Apply this patch? [y/N] '))) chosen.push(p);
    }
    rl.close();
  }
  const applied = await applyPatches(chosen, {root: res.root, out: res.out});
  for (const a of applied) log(`  ${a.applied ? 'Changed' : 'Not changed'} ${a.file || ''}${a.why ? ': ' + a.why : ''}${a.backup ? ` (backup: ${a.backup})` : ''}`);
  log('Nothing was committed. Review the changes with git diff.');
  return {...res, applied};
}

function dirty(root) {
  try { return execFileSync('git', ['-C', root, 'status', '--porcelain'], {encoding: 'utf8'}).trim().length > 0; } catch { return false; }
}

function summary({proposals, root}) {
  const lines = ['# ResponsiveLint fixes', '', `Source folder: ${root || 'unknown (overrides only)'}`, ''];
  for (const p of proposals) {
    lines.push(`## ${p.title}`, '', `- Element: \`${p.element.key}\`${p.variant ? `, with ${p.variant}` : ''}, at ${p.width} px`, `- Status: ${p.status}`);
    if (p.fix) {
      lines.push(`- Fix: ${p.fix.title}`, `- Verified at ${p.widths.join(', ')} px: the finding is gone and nothing new appears${p.variant ? ', with and without the change' : ''}.`);
      for (const x of p.patches) lines.push('', x.diff ? '```diff\n' + x.diff + '\n```' : `No source file found${x.note ? ` (${x.note})` : ''}. Override:\n\n\`\`\`css\n${x.override}\n\`\`\``);
      if (p.screenshots?.length) lines.push('', `Before: ${p.screenshots[0]}  `, `After: ${p.screenshots[1]}`);
    }
    for (const t of p.tried.filter((t) => t.result !== 'verified')) lines.push(`- Tried: ${t.title}: ${t.result}${t.added?.length ? ` (${t.added.slice(0, 3).join('; ')})` : ''}`);
    lines.push('');
  }
  return lines.join('\n');
}
