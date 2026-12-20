// Snapshots come off the device as test attachments in the .xcresult bundle. This exports them with
// xcresulttool and puts each back at its path: <screen>/<state>/<file>.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir, readFile, rename, rm, mkdtemp, writeFile, lstat} from 'node:fs/promises';
import {join, dirname, basename} from 'node:path';

const run = promisify(execFile);

/** "rl__Planted__start__w320-default-light.json" (plus any suffix Xcode adds) → "Planted/start/w320-default-light.json". */
export function attachmentPath(name) {
  const m = /^rl__(.+?)(?:_\d+_[0-9A-Fa-f-]{36})?\.(json|png)$/.exec(name || '');
  if (!m) return null;
  const parts = m[1].split('__');
  if (parts.length !== 3 || parts.some((p) => !p || p.includes('/') || p === '.' || p === '..')) return null;
  return join(...parts) + '.' + m[2];
}

/** Export the ResponsiveLint attachments of an .xcresult into dir. Returns how many files were written. */
export async function exportSnapshots(xcresult, dir) {
  const marker = '.responsivelint-export';
  const signature = 'ResponsiveLint xcresult export v1\n';
  await mkdir(dirname(dir), {recursive: true});
  const temp = await mkdtemp(join(dirname(dir), '.rl-export-'));
  const raw = join(temp, 'attachments'), ready = join(temp, 'ready'), old = join(temp, 'previous');
  let keepBackup = false;
  try {
    await mkdir(ready);
    await run('xcrun', ['xcresulttool', 'export', 'attachments', '--path', xcresult, '--output-path', raw], {maxBuffer: 64 << 20});
    const manifest = JSON.parse(await readFile(join(raw, 'manifest.json'), 'utf8'));
    let n = 0, snapshots = 0;
    for (const test of manifest) for (const a of test.attachments || []) {
      const rel = attachmentPath(a.suggestedHumanReadableName);
      if (!rel) continue;
      const name = a.exportedFileName;
      if (!name || basename(name) !== name || !(await lstat(join(raw, name))).isFile()) throw new Error('Invalid attachment filename.');
      const to = join(ready, rel);
      await mkdir(dirname(to), {recursive: true});
      await rename(join(raw, name), to);
      if (rel.endsWith('.json')) snapshots++;
      n++;
    }
    if (!snapshots) throw new Error('The test result contains no ResponsiveLint snapshots.');
    await writeFile(join(ready, marker), signature);
    const existing = await lstat(dir).catch((e) => { if (e.code !== 'ENOENT') throw e; });
    if (existing) {
      const stamp = join(dir, marker);
      if (!existing.isDirectory() || !(await lstat(stamp).catch(() => null))?.isFile() ||
          await readFile(stamp, 'utf8') !== signature) {
        throw new Error(`Move ${dir} aside first because it is not a marked ResponsiveLint export.`);
      }
      await rename(dir, old);
      keepBackup = true;
    }
    try { await rename(ready, dir); }
    catch (error) {
      if (keepBackup) await rename(old, dir);
      keepBackup = false;
      throw error;
    }
    keepBackup = false;
    return n;
  } finally {
    if (!keepBackup) await rm(temp, {recursive: true, force: true});
  }
}
