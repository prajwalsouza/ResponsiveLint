import {readdir, readFile} from 'node:fs/promises';
import {join, relative, dirname} from 'node:path';
import {SNAPSHOT_FORMAT} from './rules.js';

const positive = (n) => Number.isFinite(n) && n > 0;
const name = (s) => typeof s === 'string' && s.trim().length > 0;
const rect = (r) => r && ['left', 'top', 'right', 'bottom'].every((k) => Number.isFinite(r[k]));
const strings = (a) => Array.isArray(a) && a.every((v) => typeof v === 'string');

function problem(s, platform) {
  if (s?.format !== SNAPSHOT_FORMAT) return 'unknown snapshot format';
  if (s.platform !== platform) return 'expected ' + platform;
  if (!name(s.state?.id) || !name(s.state.label)) return 'invalid state';
  if (!positive(s.width) || !positive(s.height)) return 'invalid dimensions';
  if (!name(s.theme) || (platform === 'android' ? !positive(s.fontScale) : !name(s.contentSize))) return 'invalid theme or text size';
  if (s.locale != null && typeof s.locale !== 'string') return 'invalid locale';
  if (s.items != null && (!Number.isSafeInteger(s.items) || s.items < 0)) return 'invalid item count';
  if (s.screenshot != null && (!name(s.screenshot) || /[/\\]/.test(s.screenshot))) return 'invalid screenshot name';
  if (s.spacingScale != null && (!Array.isArray(s.spacingScale) || !s.spacingScale.every(Number.isFinite))) return 'invalid spacing scale';
  for (const field of ['texts', 'clips', 'controls', 'elements', 'icons', 'boxes']) {
    if (!(field in s) && !['texts', 'clips', 'controls'].includes(field)) continue;
    if (!Array.isArray(s[field])) return 'invalid ' + field;
    for (const item of s[field]) {
      if (!name(item?.key) || (item.ignore != null && !strings(item.ignore)) ||
          (item.within != null && !strings(item.within)) || (item.lineTexts != null && !strings(item.lineTexts)) ||
          (item.text != null && typeof item.text !== 'string')) return 'invalid ' + field;
      if (field === 'texts') {
        if (typeof item.text !== 'string' || !Array.isArray(item.rects) || !item.rects.length || !item.rects.every(rect) ||
            (item.contrast && !positive(item.contrast.ratio))) return 'invalid text measurement';
      } else if (!rect(item.rect)) return 'invalid ' + field + ' rectangle';
      if (field === 'elements' && !name(item.role)) return 'invalid element role';
      if (field === 'icons' && ((item.box && !rect(item.box)) || (item.name != null && !name(item.name)))) return 'invalid icon';
      if (field === 'clips' && typeof item.text !== 'string') return 'invalid clip';
      if (field === 'controls' && typeof item.visible !== 'boolean') return 'invalid control';
      if (field === 'boxes' && (!rect(item.ink) || !Array.isArray(item.padding) || !Array.isArray(item.border))) return 'invalid box';
    }
  }
  const ov = s.overflow;
  if (ov != null && ((ov.ignore != null && !strings(ov.ignore)) || !positive(ov.pageWidth) || !positive(ov.viewport) || !Array.isArray(ov.culprits) ||
      ov.culprits.some((c) => !name(c?.key) || (c.ignore != null && !strings(c.ignore))))) return 'invalid overflow';
}

export async function readNative(dir, platform, reject = (file, reason) => console.warn(`Skipped ${file} (${reason})`)) {
  const out = [];
  async function walk(d) {
    for (const e of await readdir(d, {withFileTypes: true})) {
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile() && e.name.endsWith('.json') && !e.name.startsWith('._')) {
        const file = relative(dir, p);
        let s;
        try { s = JSON.parse(await readFile(p, 'utf8')); }
        catch { reject(file, 'unreadable JSON'); continue; }
        const reason = problem(s, platform);
        if (reason) reject(file, reason);
        else out.push({...s, file, dir: relative(dir, dirname(p))});
      }
    }
  }
  await walk(dir);
  return out.sort((a, b) => a.file.localeCompare(b.file));
}
