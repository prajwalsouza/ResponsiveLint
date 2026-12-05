// The web fixer. For each finding: open it as replay does (its state, width and stress change), read which CSS
// rules the page's own stylesheets apply (Chrome DevTools Protocol, CSS domain), and try each recipe by editing
// the winning rule in ResponsiveLint's own copy of the page, so what is verified is exactly what the source patch
// will do. A candidate is kept only when the finding is gone and nothing new appears at any width checked, with
// and without the stress change. Then the edit is mapped back to the source file as a patch.
import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises';
import {join, resolve, relative, dirname, sep} from 'node:path';
import {replay} from '../../cli/replay.js';
import {candidates, AUTHORED} from './recipes.js';

const issue = (rule, keys) => rule + '|' + keys.join('+');

export async function fixWeb(report, options = {}) {
  const log = options.log || (() => {});
  const out = resolve(options.out || '.responsivelint/fixes');
  const root = report.target && !/^https?:\/\//.test(report.target) ? resolve(report.target) : options.root ? resolve(options.root) : null;
  // One finding per rule and element, warnings and errors first.
  const seen = new Set();
  const list = (report.findings || []).filter((f) => f.replay && f.severity !== 'info' && f.elements?.length).filter((f) => {
    const k = (f.underlying || f.rule) + '|' + f.elements[0].key;
    if (seen.has(k)) return false; seen.add(k); return true;
  }).slice(0, options.limit || 12);
  await mkdir(out, {recursive: true});
  if (!list.length) return {proposals: [], out};
  // Without its stress change: the same finding, replayed plain, to check the fix does not break the page as it is.
  const plain = list.filter((f) => f.replay.variant).map((f) => ({...f, replay: {...f.replay, variant: null}, plainOf: f.id}));
  const findings = [...list, ...plain];
  const s = await replay({...report, findings}, {headless: true});
  const page = s.page;
  const cdp = await page.context().newCDPSession(page);
  let sheets = new Map();
  cdp.on('CSS.styleSheetAdded', ({header}) => sheets.set(header.styleSheetId, header));
  const height = list[0].replay.height || 900;
  const widthsChecked = (f) => {
    const all = report.widths || f.widths;
    const pick = (n) => all.filter((_, i) => i % Math.max(1, Math.floor(all.length / n)) === 0);
    return [...new Set([f.replay.width, ...f.widths.slice(0, 2), ...f.widths.slice(-1), ...pick(5)])].sort((a, b) => a - b);
  };
  const go = async (i) => {
    await s.go(i);
    await page.evaluate(() => { window.__rlBar?.remove?.(); for (const e of document.querySelectorAll('[data-rl-overlay]')) e.remove(); }).catch(() => {});
    sheets = new Map();
    await cdp.send('CSS.disable').catch(() => {});
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
  };
  // Findings at each width, plus "spill" entries: the finding's element (and its parent) with text running past
  // its own box. No rule reports a word sticking out of a visible box, so a fix that only lets text escape (a
  // word that may no longer break, now wider than its column) would otherwise pass.
  const measure = async (widths, watch = []) => {
    const by = new Map();
    for (const w of widths) {
      await page.setViewportSize({width: w, height});
      await page.waitForTimeout(150);
      const r = await page.evaluate(() => __ResponsiveLint.checkNow({revealSkipped: true})).catch(() => ({findings: []}));
      const set = new Set(r.findings.map((x) => issue(x.rule, x.keys)));
      const spills = await page.evaluate((keys) => keys.filter((k) => {
        const el = document.querySelector(k);
        if (!el) return false;
        const b = el.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(el);
        const t = range.getBoundingClientRect();
        return t.width > 0 && (t.right > b.right + 2 || t.left < b.left - 2);
      }), watch).catch(() => []);
      for (const k of spills) set.add('spill|' + k);
      by.set(w, set);
    }
    return by;
  };
  const nodeOf = async (selector) => {
    const {root: doc} = await cdp.send('DOM.getDocument', {depth: 0});
    const {nodeId} = await cdp.send('DOM.querySelector', {nodeId: doc.nodeId, selector}).catch(() => ({}));
    return nodeId || null;
  };
  // What the page's own CSS declares for a node: the winning author declaration of each property.
  const authored = async (selector) => {
    const nodeId = await nodeOf(selector);
    if (!nodeId) return {decl: {}, rules: []};
    const m = await cdp.send('CSS.getMatchedStylesForNode', {nodeId});
    const decl = {};
    const rules = (m.matchedCSSRules || []).filter((x) => x.rule.origin === 'regular' && x.rule.style.range).map((x) => x.rule);
    for (const rule of rules) for (const p of rule.style.cssProperties) {
      if (p.disabled || !p.text || !p.range) continue;
      if (decl[p.name]?.important && !p.important) continue;
      decl[p.name] = {value: p.value, important: !!p.important, rule, prop: p};
    }
    return {decl, rules};
  };
  const facts = async (f) => {
    const dom = await page.evaluate((key) => {
      const R = __ResponsiveLint, el = document.querySelector(key);
      if (!el) return null;
      const info = (e) => { const c = getComputedStyle(e); return {key: R.elementKey(e), display: c.display, flexDirection: c.flexDirection, flexWrap: c.flexWrap, text: (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}; };
      const p = el.parentElement;
      return {self: info(el), parent: p && p !== document.body ? info(p) : null, siblings: p ? [...p.children].filter((x) => x !== el && x.textContent.trim()).slice(0, 4).map(info) : []};
    }, f.elements[0].key).catch(() => null);
    if (!dom) return null;
    for (const n of [dom.self, dom.parent, ...dom.siblings]) {
      if (!n) continue;
      const a = await authored(n.key);
      n.authored = Object.fromEntries(AUTHORED.filter((k) => a.decl[k]).map((k) => [k, a.decl[k].value]));
    }
    return dom;
  };
  const targetKey = (c, fx) => (c.target === 'self' ? fx.self.key : c.target === 'parent' ? fx.parent?.key : c.target.slice('sibling:'.length));

  // Apply a candidate to the winning rules, in the page's own stylesheets. Returns the edits made, or null.
  const apply = async (c, key) => {
    const {decl, rules} = await authored(key);
    const edits = new Map(); // styleSheetId + range → {rule, text}
    const editOf = (rule) => {
      const k = rule.style.styleSheetId + ':' + JSON.stringify(rule.style.range);
      if (!edits.has(k)) edits.set(k, {rule, text: rule.style.cssText});
      return edits.get(k);
    };
    // The rule new declarations go into: where a replaced one was, or the most specific rule for the element.
    // Otherwise the rule that sets a related property (flex-wrap goes where display: flex is), then the last rule.
    const home = c.remove.map((p) => decl[p]?.rule).find(Boolean) || (c.near || []).map((p) => decl[p]?.rule).find(Boolean) || rules[rules.length - 1] || null;
    // A new declaration takes the place of one it replaces (height: 26px → min-height: 26px), so the diff is one line.
    const removed = c.remove.filter((p) => decl[p]);
    for (const [p, v] of Object.entries(c.set)) {
      const d = decl[p];
      if (d) { const e = editOf(d.rule); e.text = swap(e.text, d.prop.text, `${p}: ${v};`); continue; }
      const r = removed.shift();
      if (r) { const e = editOf(decl[r].rule); e.text = swap(e.text, decl[r].prop.text, `${p}: ${v};`); continue; }
      if (!home) return null;
      const e = editOf(home);
      const indent = (e.text.match(/\n([ \t]+)\S/) || [])[1];
      const trail = e.text.match(/\s*$/)[0];
      e.text = indent ? e.text.replace(/\s*$/, '') + `\n${indent}${p}: ${v};` + trail : e.text.replace(/;?\s*$/, () => (e.text.trim() ? '; ' : ' ')) + `${p}: ${v}; `;
    }
    for (const p of removed) {
      const e = editOf(decl[p].rule);
      e.text = swap(e.text, decl[p].prop.text, '').replace(/\n[ \t]*\n/, '\n');
    }
    if (!edits.size) return null;
    // One edit per call, the last in each sheet first, so no edit shifts the position of another.
    const list = [...edits.values()].sort((x, y) => y.rule.style.range.startLine - x.rule.style.range.startLine || y.rule.style.range.startColumn - x.rule.style.range.startColumn);
    for (const {rule, text} of list) await cdp.send('CSS.setStyleTexts', {edits: [{styleSheetId: rule.style.styleSheetId, range: rule.style.range, text}]});
    return list.map(({rule, text}) => ({header: sheets.get(rule.style.styleSheetId), range: rule.style.range, selector: rule.selectorList?.text, oldText: rule.style.cssText, newText: text}));
  };

  const proposals = [];
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    const rule = f.underlying || f.rule;
    // The finding at one width: same rule, on one of its elements (page-overflow keeps only its first culprit).
    const keys = new Set(f.elements.map((e) => e.key));
    const has = (set) => [...set].some((x) => x.startsWith(rule + '|') && x.slice(rule.length + 1).split('+').some((k) => keys.has(k)));
    const W = widthsChecked(f);
    const pi = f.replay.variant ? findings.findIndex((x) => x.plainOf === f.id) : -1;
    const entry = {id: f.id, rule: f.rule, underlying: f.underlying, title: f.title, element: f.elements[0], variant: f.replay.variant?.label || null, width: f.replay.width, tried: []};
    proposals.push(entry);
    try {
      await go(i);
      const fx = await facts(f);
      if (!fx) { entry.status = 'element not found'; continue; }
      const watch = [fx.self.key, ...(fx.parent ? [fx.parent.key] : [])];
      const before = await measure(W, watch);
      if (![...before.values()].some(has)) { entry.status = 'did not reproduce'; continue; }
      const beforePlain = pi >= 0 ? (await go(pi), await measure(W, watch)) : null;
      const cands = candidates(f, fx).map((c) => ({...c, parts: [{key: targetKey(c, fx), set: c.set, remove: c.remove}]})).filter((c) => c.parts[0].key);
      // Several culprits (page-overflow): the finding goes only when each is fixed, so also try them together,
      // each with its own first recipe.
      if (f.elements.length > 1) {
        const parts = [], titles = [];
        for (const el of f.elements.slice(0, 3)) {
          const fe = await facts({...f, elements: [el]});
          const c = fe && candidates({...f, elements: [el]}, fe)[0];
          if (!c) continue;
          const key = targetKey(c, fe);
          if (key) { parts.push({key, set: c.set, remove: c.remove}); titles.push(`${el.text || el.key}: ${c.title.charAt(0).toLowerCase()}${c.title.slice(1)}`); }
        }
        if (parts.length > 1) cands.push({id: 'together', title: titles.join('; '), parts, set: {}, remove: []});
      }
      if (!cands.length) { entry.status = 'no recipe for this cause'; continue; }
      const applyAll = async (c) => {
        const all = [];
        for (const part of c.parts) { const e = await apply(part, part.key); if (!e) return null; all.push(...e); }
        return all;
      };
      for (const c of cands) {
        const key = c.parts.map((x) => x.key).join(', ');
        const t = {id: c.id, title: c.title, target: key};
        entry.tried.push(t);
        await go(i);
        const shotBefore = await shot(page, f.elements[0].key, f.replay.width, height);
        const edits = await applyAll(c).catch((e) => { t.error = e.message; return null; });
        if (!edits) { t.result = t.error ? 'could not edit' : 'no rule to edit'; continue; }
        const after = await measure(W, watch);
        const fixed = W.every((w) => !has(after.get(w)));
        const added = W.flatMap((w) => [...after.get(w)].filter((x) => !before.get(w).has(x)).map((x) => `${x} at ${w} px`));
        let addedPlain = [];
        if (fixed && !added.length && beforePlain) {
          await go(pi);
          if (await applyAll(c)) {
            const ap = await measure(W, watch);
            addedPlain = W.flatMap((w) => [...ap.get(w)].filter((x) => !beforePlain.get(w).has(x)).map((x) => `${x} at ${w} px without ${f.replay.variant.label}`));
          }
        }
        t.fixed = fixed; t.added = [...added, ...addedPlain];
        if (!fixed || t.added.length) { t.result = !fixed ? 'the finding remains' : 'causes a new finding'; continue; }
        // Verified: map the edit to the source and show it.
        await go(i); await applyAll(c);
        const shotAfter = await shot(page, f.elements[0].key, f.replay.width, height);
        t.result = 'verified';
        Object.assign(entry, {status: 'verified', fix: {id: c.id, title: c.title, target: key, parts: c.parts}, widths: W,
          patches: await Promise.all(edits.map((e) => toPatch(e, {root, pageUrl: page.url()})))});
        const base = join(out, f.id);
        if (shotBefore) await writeFile(base + '-before.png', shotBefore);
        if (shotAfter) await writeFile(base + '-after.png', shotAfter);
        entry.screenshots = shotBefore && shotAfter ? [relative(process.cwd(), base + '-before.png'), relative(process.cwd(), base + '-after.png')] : [];
        break;
      }
      if (!entry.status) entry.status = 'no candidate passed';
    } catch (e) {
      entry.status = 'error: ' + String(e.message).split('\n')[0];
    }
    log(`  ${entry.status === 'verified' ? '✓' : '·'} ${f.title} (${f.elements[0].key}): ${entry.status}${entry.fix ? ' — ' + entry.fix.title : ''}`);
  }
  await s.close();
  for (const p of proposals) {
    if (p.status !== 'verified') continue;
    const diff = p.patches.map((x) => x.diff || x.override).join('\n');
    await writeFile(join(out, p.id + (p.patches.every((x) => x.diff) ? '.patch' : '.css')), diff + '\n');
  }
  await writeFile(join(out, 'fixes.json'), JSON.stringify({target: report.target, root, proposals}, null, 2));
  return {proposals, out, root};
}

/** Replace one whole declaration: "height: 26px;" must not match inside "min-height: 26px;". */
function swap(text, decl, by) {
  const esc = decl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp('(^|[;{\\s])' + esc), (m, pre) => pre + by);
}

async function shot(page, key, width, height) {
  await page.setViewportSize({width, height});
  await page.waitForTimeout(150);
  const r = await page.evaluate((key) => { const el = document.querySelector(key); if (!el) return null; el.scrollIntoView({block: 'center'}); const b = el.getBoundingClientRect(); return {x: b.left, y: b.top, w: b.width, h: b.height}; }, key).catch(() => null);
  if (!r) return null;
  const pad = 48;
  const clip = {x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.min(width, r.w + 2 * pad), height: Math.min(height, r.h + 2 * pad)};
  if (clip.width < 4 || clip.height < 4) return null;
  return page.screenshot({clip}).catch(() => null);
}

/**
 * An edit to a rule → a patch on the source file. The stylesheet's URL maps to a file in the served folder; the
 * rule's text must be found there exactly (a built or minified stylesheet is not the source), otherwise the patch
 * is a CSS override to place by hand.
 */
async function toPatch(e, {root, pageUrl}) {
  const where = e.header?.sourceURL || pageUrl;
  const override = `/* ${where}${e.selector ? ` — ${e.selector}` : ''} */\n${e.selector || ':root'} {${e.newText}}`;
  const res = {selector: e.selector, url: where, oldText: e.oldText, newText: e.newText, override};
  if (!root || !e.header) return res;
  let file;
  try {
    const u = new URL(where);
    file = resolve(root, '.' + decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(root + sep)) return res;
  } catch { return res; }
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text == null) return res;
  // Where the rule's body starts in the file: the sheet's own offset (an inline <style>) plus the range in the sheet.
  const lines = text.split('\n');
  const line = (e.header.startLine || 0) + e.range.startLine;
  const col = (e.range.startLine === 0 ? e.header.startColumn || 0 : 0) + e.range.startColumn;
  let at = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0) + col;
  if (text.slice(at, at + e.oldText.length) !== e.oldText) {
    const found = text.indexOf(e.oldText);
    if (found < 0 || text.indexOf(e.oldText, found + 1) >= 0) return {...res, note: 'The rule was not found as written in the source file; place the override by hand.'};
    at = found;
  }
  const next = text.slice(0, at) + e.newText + text.slice(at + e.oldText.length);
  return {...res, file: relative(root, file), at, diff: unifiedDiff(relative(root, file), text, next)};
}

/** A small unified diff with two lines of context around each change. */
export function unifiedDiff(name, a, b) {
  const A = a.split('\n'), B = b.split('\n');
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length - 1, eb = B.length - 1;
  while (ea >= s && eb >= s && A[ea] === B[eb]) { ea--; eb--; }
  const from = Math.max(0, s - 2), toA = Math.min(A.length - 1, ea + 2), toB = Math.min(B.length - 1, eb + 2);
  const out = [`--- a/${name}`, `+++ b/${name}`, `@@ -${from + 1},${toA - from + 1} +${from + 1},${toB - from + 1} @@`];
  for (let i = from; i < s; i++) out.push(' ' + A[i]);
  for (let i = s; i <= ea; i++) out.push('-' + A[i]);
  for (let i = s; i <= eb; i++) out.push('+' + B[i]);
  for (let i = ea + 1; i <= toA; i++) out.push(' ' + A[i]);
  return out.join('\n');
}

/** Apply verified patches to the source files: each rule's old text is replaced where it is found exactly. */
export async function applyPatches(proposals, {root, out}) {
  const done = [];
  for (const p of proposals) {
    for (const x of p.patches || []) {
      if (!x.file) { done.push({id: p.id, applied: false, why: 'no source file'}); continue; }
      const file = resolve(root, x.file);
      if (!file.startsWith(root + sep)) continue;
      const text = await readFile(file, 'utf8');
      const at = text.slice(x.at, x.at + x.oldText.length) === x.oldText ? x.at : text.indexOf(x.oldText);
      if (at < 0) { done.push({id: p.id, file: x.file, applied: false, why: 'the source changed since the check'}); continue; }
      const backup = join(out, 'backup', x.file);
      await mkdir(dirname(backup), {recursive: true});
      await copyFile(file, backup).catch(() => {});
      await writeFile(file, text.slice(0, at) + x.newText + text.slice(at + x.oldText.length));
      done.push({id: p.id, file: x.file, applied: true, backup: relative(process.cwd(), backup)});
    }
  }
  return done;
}
