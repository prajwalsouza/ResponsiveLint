// Stress variants: changes made to ResponsiveLint's own copy of the page (never the reader's) to see what
// breaks with larger text, wider spacing, longer text or more items. They read only standard signals (tags,
// ARIA, attributes, computed layout), never class names. Each returns a short summary of what it changed.
import {elementKey} from './dom.js';
import {moreItems as moreItemsRef} from './lists.js';

// ---------------------------------------------------------------- pseudo-localisation

const ACCENT = {a: 'á', b: 'ƀ', c: 'ç', d: 'ð', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'í', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ', n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'ü', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Á', B: 'Ɓ', C: 'Ç', D: 'Ð', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Í', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ṁ', N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Ü', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž'};
const FILLER = ['ļöŕéɱ', 'íþšüɱ', 'ðöļöŕ', 'šíţ', 'áɱéţ', 'çöñš', 'éçţéţüŕ'];

/**
 * How much translated text usually grows over English, by the length of the source text. Short labels grow
 * the most. "extreme" doubles it.
 */
export function growthFor(length, level = 'normal') {
  const g = length <= 5 ? 2 : length <= 10 ? 1 : length <= 20 ? 0.8 : length <= 70 ? 0.4 : 0.3;
  return level === 'extreme' ? g * 2 : g;
}

/** "Save" → "[Šávé ļöŕé]": accented, bracketed and grown to the expected length. */
export function pseudoText(text, level = 'normal') {
  const core = text.trim();
  if (!core) return text;
  const target = Math.round(core.length * (1 + growthFor(core.length, level)));
  let out = core.replace(/[A-Za-z]/g, (ch) => ACCENT[ch] || ch);
  for (let i = 0; out.length + 2 < target; i++) out += ' ' + FILLER[i % FILLER.length];
  const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
  return lead + '[' + out.slice(0, Math.max(core.length, target - 2)) + ']' + trail;
}

const KEEP = 'script,style,noscript,template,code,kbd,pre,samp,var,time,svg,math,[translate=no],[aria-hidden=true],[data-rl-overlay],[contenteditable],[data-rl-ignore~=longer-text],[data-rl-ignore=""],[data-rl-ignore=all]';
const NUMERIC = /^[\d\s.,:;/+\-–—%$€£¥#()×x°'"]+$/;
const DATE = /^(\d{1,4}[./-]\d{1,2}([./-]\d{1,4})?|\d{1,2}:\d{2}(:\d{2})?(\s?[ap]\.?m\.?)?)$/i;

/** Text nodes a translator would translate. */
export function translatableTextNodes(root) {
  const out = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim();
    if (!t || NUMERIC.test(t) || DATE.test(t) || !/\p{L}/u.test(t)) continue;
    if (n.parentElement?.closest(KEEP)) continue;
    out.push(n);
  }
  return out;
}

/** Grow every translatable text on the page. Records each element's growth in data-rl-growth. */
export function pseudoLocalize(doc = document, level = 'normal') {
  let count = 0;
  for (const n of translatableTextNodes(doc.body)) {
    const len = n.textContent.trim().length;
    n.textContent = pseudoText(n.textContent, level);
    n.parentElement?.setAttribute('data-rl-growth', '+' + Math.round(growthFor(len, level) * 100) + '%');
    count++;
  }
  for (const el of doc.querySelectorAll('input[placeholder],textarea[placeholder]')) {
    if (!el.closest(KEEP)) el.placeholder = pseudoText(el.placeholder, level);
  }
  return {texts: count};
}

// ---------------------------------------------------------------- lists: the page's loops

const LIST_ROLES = 'ul,ol,dl,table,tbody,thead,[role=list],[role=grid],[role=feed],[role=tablist],[role=listbox],[role=menu],[role=menubar],[role=radiogroup],[role=tree],[role=rowgroup],[role=table]';

/** The structure of an element without its text or classes: tag tree two levels deep and its display. */
function shape(el, depth = 2) {
  const kids = depth ? [...el.children].slice(0, 8).map((c) => shape(c, depth - 1)).join(',') : '';
  return el.tagName + (el.getAttribute('role') ? '@' + el.getAttribute('role') : '') + (kids ? '(' + kids + ')' : '');
}

/**
 * Lists found by standard roles and tags, and by behaviour: three or more siblings with the same structure
 * and about the same size. Returns [{container, key, items, axis, scroller, count, standard}].
 */
export function findLists(doc = document) {
  const win = doc.defaultView;
  const out = [];
  const seen = new Set();
  const consider = (parent, standard) => {
    // Drawings and running text are not lists: SVG shapes and labels, and the words or letters of a heading.
    if (seen.has(parent) || parent.closest('[data-rl-overlay],svg,math')) return;
    if (!standard && parent.matches('h1,h2,h3,h4,h5,h6,p,label,button,a,span,em,strong,code,pre')) return;
    const kids = [...parent.children].filter((c) => {
      const s = win.getComputedStyle(c);
      if (s.display === 'none' || s.position === 'absolute' || s.position === 'fixed') return false;
      if (!standard && s.display === 'inline') return false;
      const r = c.getBoundingClientRect(); return r.width > 0 && r.height > 0;
    });
    const groups = new Map();
    for (const k of kids) { const sh = shape(k); if (!groups.has(sh)) groups.set(sh, []); groups.get(sh).push(k); }
    let best = null;
    for (const g of groups.values()) if (!best || g.length > best.length) best = g;
    if (!best || best.length < (standard ? 2 : 3)) return;
    const rects = best.map((b) => b.getBoundingClientRect());
    if (!standard) {
      // Behaviour: about the same size along one axis, and displayed the same way.
      const disp = new Set(best.map((b) => win.getComputedStyle(b).display));
      const w = rects.map((r) => r.width), h = rects.map((r) => r.height);
      const close = (xs) => Math.max(...xs) <= 1.6 * Math.min(...xs) + 4;
      if (disp.size > 1 || !(close(w) || close(h))) return;
      // A list holds content: items with some text or a control.
      if (!best.every((b) => (b.textContent || '').trim() || b.querySelector('img,svg,button,a,input'))) return;
    }
    seen.add(parent);
    const tops = new Set(rects.map((r) => Math.round(r.top / 4))), lefts = new Set(rects.map((r) => Math.round(r.left / 4)));
    const axis = tops.size === 1 ? 'horizontal' : lefts.size === 1 ? 'vertical' : 'grid';
    out.push({container: parent, key: elementKey(parent), items: best, count: best.length, axis, scroller: scrollerOf(parent, axis), standard});
  };
  for (const el of doc.querySelectorAll(LIST_ROLES)) if (el.children.length) consider(el.tagName === 'TABLE' ? (el.tBodies[0] || el) : el, true);
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
  for (let el = walker.nextNode(); el; el = walker.nextNode()) if (el.children.length >= 3) consider(el, false);
  // Inner lists of lists (each item's own row of children) are not lists of their own when they repeat.
  return out.filter((l) => !out.some((o) => o !== l && o.items.some((it) => it.contains(l.container) && it !== l.container)) || l.standard);
}

/** The nearest box (the list or an ancestor) that scrolls along the list's axis. */
export function scrollerOf(el, axis = 'vertical') {
  const win = el.ownerDocument.defaultView;
  for (let n = el; n && n !== el.ownerDocument.body; n = n.parentElement) {
    const s = win.getComputedStyle(n);
    const y = /auto|scroll/.test(s.overflowY), x = /auto|scroll/.test(s.overflowX);
    if ((axis !== 'horizontal' && y) || (axis !== 'vertical' && x)) return n;
  }
  return null;
}

// ---------------------------------------------------------------- borrowing real text

// Data is borrowed even where it is not translated (names, numbers): only code and hidden text stay.
const DATA_KEEP = 'script,style,noscript,template,code,kbd,pre,samp,svg,math,[aria-hidden=true],[data-rl-overlay],[contenteditable],[data-rl-ignore~=longer-text],[data-rl-ignore=""],[data-rl-ignore=all]';

/** Text nodes of an item in document order, with their path inside the item. */
function itemTexts(item) {
  const out = [];
  const w = item.ownerDocument.createTreeWalker(item, NodeFilter.SHOW_TEXT);
  let i = 0;
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.trim() && !n.parentElement.closest(DATA_KEEP)) out.push({n, i: i++});
  return out;
}

/**
 * Lists are data-driven, so any item can hold the longest text another item holds. Give every item the
 * longest text at each position, or that text twice ("double").
 */
export function borrowLongest(doc = document, double = false) {
  let changed = 0;
  for (const l of findLists(doc)) {
    const per = l.items.map(itemTexts);
    const slots = Math.min(...per.map((p) => p.length));
    for (let s = 0; s < slots; s++) {
      const longest = per.map((p) => p[s].n.textContent.trim()).reduce((a, b) => (b.length > a.length ? b : a), '');
      if (!longest) continue;
      const text = double ? longest + ' ' + longest : longest;
      for (const p of per) {
        const n = p[s].n, before = n.textContent.trim().length;
        if (n.textContent.trim() === text) continue;
        n.textContent = text;
        n.parentElement.setAttribute('data-rl-growth', before ? '+' + Math.round((text.length / before - 1) * 100) + '%' : 'filled');
        changed++;
      }
    }
  }
  // Fields: as long as they allow, or a long value.
  for (const el of doc.querySelectorAll('input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],textarea')) {
    if (el.closest(KEEP) || el.disabled || el.readOnly) continue;
    const max = +el.getAttribute('maxlength') || 0;
    el.value = (double ? 'Wolfeschlegelsteinhausenbergerdorff ' : 'Bartholomew-Featherstonehaugh ').repeat(8).slice(0, max > 0 ? Math.min(max, 400) : (double ? 240 : 120));
    changed++;
  }
  return {texts: changed};
}

// ---------------------------------------------------------------- WCAG 1.4.12 text spacing

export function textSpacing(doc = document) {
  const s = doc.createElement('style');
  s.setAttribute('data-rl-overlay', 'text-spacing');
  s.textContent = '*:not([data-rl-overlay]){line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
  doc.head.append(s);
  return {applied: true};
}

/** Apply one variant in the page (the runner sets text size itself, through the browser). */
export function applyVariant(v, doc = document) {
  // A combination: more items first (so clones get the longer text too), then longer text, then spacing.
  if (v.parts) {
    const rank = {items: 0, siblings: 1, pseudo: 2, textSpacing: 3};
    for (const p of [...v.parts].filter((x) => x.apply).sort((a, b) => rank[a.apply] - rank[b.apply])) applyVariant(p, doc);
    return {};
  }
  if (v.apply === 'items') return moreItemsRef(doc, v.count);
  if (v.apply === 'pseudo') return pseudoLocalize(doc, v.level);
  if (v.apply === 'siblings') return borrowLongest(doc, !!v.double);
  if (v.apply === 'textSpacing') return textSpacing(doc);
  return {};
}

/** How much each grown element grew, keyed by element and by its nearest ancestors (clipping boxes). */
export function growthMap(doc = document) {
  const out = new Map();
  for (const el of doc.querySelectorAll('[data-rl-growth]')) {
    let n = el;
    for (let d = 0; d < 4 && n && n !== doc.body; d++, n = n.parentElement) {
      const k = elementKey(n);
      if (!out.has(k)) out.set(k, el.getAttribute('data-rl-growth'));
    }
  }
  return [...out].map(([key, growth]) => ({key, growth}));
}
