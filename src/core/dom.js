// DOM helpers that run inside the page. They read only standard signals (HTML elements, ARIA, computed
// style, boxes) and never interpret class names, so they work on any codebase in any language.

export const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TITLE', 'OPTION', 'HEAD', 'META', 'LINK']);

export const INTERACTIVE_SELECTOR = [
  'button', 'a[href]', 'summary', 'select', 'textarea',
  'input:not([type=hidden])',
  '[role=button]', '[role=tab]', '[role=link]', '[role=menuitem]', '[role=switch]', '[role=checkbox]', '[role=option]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** A key that identifies an element by its position in the tree, anchored on the nearest id. */
export function elementKey(el) {
  const parts = [];
  for (let node = el; node && node.nodeType === 1 && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) { parts.unshift('#' + node.id); return parts.join('>'); }
    const parent = node.parentElement;
    const index = parent ? Array.prototype.indexOf.call(parent.children, node) + 1 : 1;
    parts.unshift(node.tagName.toLowerCase() + ':nth-child(' + index + ')');
  }
  parts.unshift('body');
  return parts.join('>');
}

/** A CSS selector for an element key (keys are written so that they are valid selectors). */
export const keySelector = (key) => key;

export function ignoredRules(el) {
  const out = new Set();
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const v = node.getAttribute && node.getAttribute('data-rl-ignore');
    if (v != null) { if (v === '' || v === 'all') out.add('all'); else v.split(/[\s,]+/).forEach((r) => out.add(r)); }
  }
  return out;
}

export function createContext() {
  const style = new Map(), opacity = new Map(), clip = new Map(), fixed = new Map();
  const cs = (el) => { let s = style.get(el); if (!s) { s = getComputedStyle(el); style.set(el, s); } return s; };

  /** Opacity after multiplying every ancestor's opacity. */
  function effectiveOpacity(el) {
    if (!el || el.nodeType !== 1) return 1;
    if (opacity.has(el)) return opacity.get(el);
    const v = parseFloat(cs(el).opacity || '1') * effectiveOpacity(el.parentElement);
    opacity.set(el, v); return v;
  }
  /** Whether the element or an ancestor is fixed or sticky (it moves with the viewport, by design). */
  function isPinned(el) {
    if (!el || el.nodeType !== 1) return false;
    if (fixed.has(el)) return fixed.get(el);
    const p = cs(el).position;
    const v = p === 'fixed' || p === 'sticky' || isPinned(el.parentElement);
    fixed.set(el, v); return v;
  }
  /** The part of the document an element's content can show in, after ancestors that clip overflow. */
  function clipRect(el) {
    if (!el || el.nodeType !== 1 || el === document.documentElement) return {left: -1e9, top: -1e9, right: 1e9, bottom: 1e9};
    if (clip.has(el)) return clip.get(el);
    const parent = clipRect(el.parentElement);
    const s = cs(el);
    let out = parent;
    if (el !== document.body && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) {
      const r = el.getBoundingClientRect();
      const box = {left: r.left + scrollX + el.clientLeft, top: r.top + scrollY + el.clientTop};
      box.right = box.left + el.clientWidth; box.bottom = box.top + el.clientHeight;
      out = {
        left: s.overflowX === 'visible' ? parent.left : Math.max(parent.left, box.left),
        right: s.overflowX === 'visible' ? parent.right : Math.min(parent.right, box.right),
        top: s.overflowY === 'visible' ? parent.top : Math.max(parent.top, box.top),
        bottom: s.overflowY === 'visible' ? parent.bottom : Math.min(parent.bottom, box.bottom),
      };
    }
    if (s.position === 'fixed') out = {left: -1e9, top: -1e9, right: 1e9, bottom: 1e9};
    clip.set(el, out); return out;
  }
  function hidden(el) {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      if (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('inert') || node.hidden) return true;
    }
    const s = cs(el);
    return s.visibility !== 'visible' || s.display === 'none' || s.contentVisibility === 'hidden';
  }
  return {cs, effectiveOpacity, isPinned, clipRect, hidden};
}

export const intersect = (a, b) => ({left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom)});
export const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);

/** Line boxes of an element's own text (not its children's), in document coordinates, cut to what can show. */
export function ownTextRects(el, ctx) {
  const rects = [];
  let text = '';
  const clipTo = ctx.clipRect(el);
  for (const node of el.childNodes) {
    if (node.nodeType !== 3 || !node.textContent.trim()) continue;
    text += node.textContent;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const doc = {left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY};
      const cut = intersect(doc, clipTo);
      if (area(cut) > 0) rects.push(cut);
    }
  }
  return {text: text.replace(/\s+/g, ' ').trim(), rects};
}

/** Count lines from line boxes: boxes whose vertical centres are close belong to one line. */
export function countLines(rects) {
  const centres = rects.map((r) => (r.top + r.bottom) / 2).sort((a, b) => a - b);
  let lines = 0, last = -1e9;
  for (const c of centres) { if (c - last > 3) { lines++; last = c; } }
  return lines;
}

export function label(el, text) {
  const name = el.getAttribute('aria-label') || text || el.getAttribute('title') || el.getAttribute('alt') || '';
  return name.replace(/\s+/g, ' ').trim().slice(0, 60);
}
