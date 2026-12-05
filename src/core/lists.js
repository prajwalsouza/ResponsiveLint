// Lists and scroll edges, in the page. Lists come from findLists (standard roles and tags, and siblings that
// repeat the same structure). The checks read computed style and boxes only, never class names, and put any
// scroll position they change back.
import {elementKey, label} from './dom.js';
import {findLists, scrollerOf} from './stress.js';

// ---------------------------------------------------------------- more items (a stress variant)

const MAX_CLONES = 3000;

/** Give every list n items: clone real items in turn, or remove them. Clones lose their ids. */
export function moreItems(doc = document, n = 50) {
  let budget = MAX_CLONES, lists = 0;
  for (const l of findLists(doc)) {
    // Navigation is written by hand, not filled from data: menus in nav, header and footer keep their items.
    if (l.container.closest('[data-rl-overlay],[data-rl-ignore~=more-items],[data-rl-ignore=""],[data-rl-ignore=all],nav,[role=navigation],header,footer,[role=banner],[role=contentinfo]')) continue;
    const items = l.items;
    lists++;
    if (n < items.length) {
      for (const it of items.slice(n)) it.remove();
      if (n === 0) l.container.setAttribute('data-rl-emptied', '');
      continue;
    }
    // What sits between two items (whitespace, " · ") goes between the clones too, so inline lists still wrap.
    const between = [];
    if (items.length > 1) for (let x = items[0].nextSibling; x && x !== items[1]; x = x.nextSibling) between.push(x);
    let anchor = items[items.length - 1];
    for (let i = items.length; i < n && budget > 0; i++, budget--) {
      const c = items[i % items.length].cloneNode(true);
      for (const e of [c, ...c.querySelectorAll('[id]')]) e.removeAttribute('id');
      const sep = between.map((x) => x.cloneNode(true));
      anchor.after(...sep, c); anchor = c;
    }
  }
  return {lists};
}

// ---------------------------------------------------------------- colours

function parseColor(s) {
  const m = (s || '').match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return {r: p[0], g: p[1], b: p[2], a: p[3] ?? 1};
}
const distance = (a, b) => Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
const css = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;

/** The colour painted behind an element: the first ancestor with an opaque enough background. */
function backgroundBehind(el) {
  const win = el.ownerDocument.defaultView;
  for (let n = el; n; n = n.parentElement) {
    const c = parseColor(win.getComputedStyle(n).backgroundColor);
    if (c && c.a > 0.5) return c;
  }
  return {r: 255, g: 255, b: 255, a: 1};
}

/** Colour stops of the first linear-gradient in a background or mask image, in order. */
function gradientStops(image) {
  const m = (image || '').match(/linear-gradient\((.*)\)/);
  if (!m) return null;
  const stops = [...m[1].matchAll(/rgba?\([^)]+\)|transparent/g)].map((x) => (x[0] === 'transparent' ? {r: 0, g: 0, b: 0, a: 0} : parseColor(x[0])));
  const dir = (m[1].match(/^\s*(to (top|bottom|left|right)|-?[\d.]+deg)/) || [])[1] || 'to bottom';
  return stops.length >= 2 ? {stops, dir} : null;
}

// ---------------------------------------------------------------- fades

/**
 * Fades at the edges of scroll boxes: a mask-image gradient on the scroller, or an overlay (an element or a
 * ::before/::after) with a gradient background placed at the scroller's top, bottom, left or right edge.
 */
function findFades(doc) {
  const win = doc.defaultView;
  const out = [];
  const scrollers = [...doc.querySelectorAll('*')].filter((el) => {
    if (el.closest('[data-rl-overlay]')) return false;
    const s = win.getComputedStyle(el);
    return /auto|scroll/.test(s.overflowY + s.overflowX) && el.clientHeight > 20 && el.clientWidth > 20;
  }).slice(0, 60);
  for (const sc of scrollers) {
    const s = win.getComputedStyle(sc);
    const mask = s.maskImage && s.maskImage !== 'none' ? s.maskImage : s.webkitMaskImage;
    const g = mask && mask !== 'none' ? gradientStops(mask) : null;
    if (g) {
      const vertical = /bottom|top|180deg|0deg/.test(g.dir) || !/left|right|90deg|270deg/.test(g.dir);
      const [a, b] = [g.stops[0], g.stops[g.stops.length - 1]];
      const startEdge = vertical ? 'top' : 'left', endEdge = vertical ? 'bottom' : 'right';
      // For "to top" the first stop is at the bottom.
      const flip = /to top|to left|0deg|270deg/.test(g.dir);
      if (a.a < 0.5) out.push({sc, edge: flip ? endEdge : startEdge, how: 'mask'});
      if (b.a < 0.5) out.push({sc, edge: flip ? startEdge : endEdge, how: 'mask'});
    }
    // Overlays: the scroller's own ::before/::after, its parent's, and positioned siblings and children.
    const box = sc.getBoundingClientRect();
    const host = [sc, sc.parentElement].filter(Boolean);
    for (const h of host) for (const pseudo of ['::before', '::after']) {
      const p = win.getComputedStyle(h, pseudo);
      if (!p || p.content === 'none' || p.display === 'none') continue;
      const grad = gradientStops(p.backgroundImage);
      if (!grad || !/absolute|sticky|fixed/.test(p.position)) continue;
      // Computed top, left, width and height of a positioned pseudo-element are resolved px, relative to its host.
      const hb = h.getBoundingClientRect();
      const t = parseFloat(p.top) || 0, l = parseFloat(p.left) || 0, w = parseFloat(p.width) || 0, ht = parseFloat(p.height) || 0;
      if (!w || !ht) continue;
      const rect = {left: hb.left + l, top: hb.top + t, right: hb.left + l + w, bottom: hb.top + t + ht};
      const edge = w >= 0.6 * hb.width ? (t + ht / 2 > hb.height / 2 ? 'bottom' : 'top') : (l + w / 2 > hb.width / 2 ? 'right' : 'left');
      out.push({sc, edge, how: 'overlay', el: h, pseudo, rect, grad, opacity: parseFloat(p.opacity)});
    }
    for (const el of [...(sc.parentElement?.children || []), ...sc.children]) {
      if (el === sc) continue;
      const e = win.getComputedStyle(el);
      if (!/absolute|sticky|fixed/.test(e.position) || e.display === 'none') continue;
      const grad = gradientStops(e.backgroundImage);
      if (!grad) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 160 && r.width > 160) continue;
      const near = (x, y) => Math.abs(x - y) <= 6;
      const edge = near(r.bottom, box.bottom) && r.height < box.height / 2 ? 'bottom' : near(r.top, box.top) && r.height < box.height / 2 ? 'top'
        : near(r.right, box.right) && r.width < box.width / 2 ? 'right' : near(r.left, box.left) && r.width < box.width / 2 ? 'left' : null;
      if (edge) out.push({sc, edge, how: 'overlay', el, rect: r, grad, opacity: parseFloat(e.opacity)});
    }
  }
  return out;
}

/** How far the scroller can still scroll towards an edge. */
function remaining(sc, edge) {
  if (edge === 'top') return sc.scrollTop;
  if (edge === 'bottom') return sc.scrollHeight - sc.clientHeight - sc.scrollTop;
  if (edge === 'left') return Math.abs(sc.scrollLeft);
  return sc.scrollWidth - sc.clientWidth - Math.abs(sc.scrollLeft);
}

/** The overlay's rectangle now (it may move with the scroll position). */
function fadeRect(f) {
  if (f.how === 'mask') {
    const b = f.sc.getBoundingClientRect();
    const d = 24;
    return f.edge === 'top' ? {left: b.left, right: b.right, top: b.top, bottom: b.top + d} : f.edge === 'bottom' ? {left: b.left, right: b.right, top: b.bottom - d, bottom: b.bottom}
      : f.edge === 'left' ? {left: b.left, right: b.left + d, top: b.top, bottom: b.bottom} : {left: b.right - d, right: b.right, top: b.top, bottom: b.bottom};
  }
  if (f.pseudo) return f.rect;
  return f.el.getBoundingClientRect();
}

/**
 * Whether `cover` is painted above `item` at the item's centre, after z-index and stacking. Overlays often
 * have pointer-events: none, so hit testing is allowed everywhere for the check.
 */
function paintedOver(doc, cover, item) {
  const b = item.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  if (x < 0 || y < 0 || x >= doc.defaultView.innerWidth || y >= doc.defaultView.innerHeight) return true;
  const allow = doc.createElement('style');
  allow.textContent = '*,*::before,*::after{pointer-events:auto!important}';
  doc.head.append(allow);
  try {
    const stack = doc.elementsFromPoint(x, y);
    const ic = stack.findIndex((e) => e === cover || cover.contains(e));
    const ii = stack.findIndex((e) => e === item || item.contains(e));
    return ic >= 0 && (ii < 0 || ic < ii);
  } finally { allow.remove(); }
}

const fadeVisible = (f) => {
  if (f.how === 'mask') return true;
  const win = f.sc.ownerDocument.defaultView;
  const s = f.pseudo ? win.getComputedStyle(f.el, f.pseudo) : win.getComputedStyle(f.el);
  return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.05;
};

/**
 * Point findings for lists and scroll edges at this width: rows of items that neither wrap nor scroll, fades
 * shown where there is nothing more, fades that do not match the background, last items that cannot be
 * scrolled clear of a fade or a sticky footer, and emptied lists that leave a blank area.
 */
export function listFindings(doc = document) {
  const win = doc.defaultView;
  const out = [];
  const page = (r) => ({left: r.left + win.scrollX, top: r.top + win.scrollY, right: r.right + win.scrollX, bottom: r.bottom + win.scrollY});
  const ignored = (el, rule) => !!el.closest(`[data-rl-ignore~="${rule}"],[data-rl-ignore=""],[data-rl-ignore=all]`);

  // ---- a row of items that neither wraps nor scrolls ----
  for (const l of findLists(doc)) {
    if (l.axis !== 'horizontal' || l.scroller || ignored(l.container, 'list-overflow')) continue;
    const c = l.container.getBoundingClientRect();
    const s = win.getComputedStyle(l.container);
    const clipped = /hidden|clip/.test(s.overflowX);
    const edge = clipped ? c.right : Math.min(c.right, win.innerWidth);
    const past = l.items.filter((it) => it.getBoundingClientRect().right > edge + 1);
    if (!past.length) continue;
    out.push({rule: 'list-overflow', keys: [l.key], elements: [{key: l.key, text: label(l.container, (l.container.textContent || '').trim())}],
      rect: page(c), measured: {items: l.count, hidden: past.length, by: Math.round(Math.max(...past.map((p) => p.getBoundingClientRect().right)) - edge), [clipped ? 'cut' : 'past']: clipped ? 'by its box' : 'the screen edge'}});
  }

  // ---- an emptied list (the 0-items variant) that leaves a blank area ----
  for (const el of doc.querySelectorAll('[data-rl-emptied]')) {
    const r = el.getBoundingClientRect();
    if (r.height >= 60 && !(el.textContent || '').trim() && !ignored(el, 'empty-list')) {
      out.push({rule: 'empty-list', keys: [elementKey(el)], elements: [{key: elementKey(el), text: 'empty list'}], rect: page(r), measured: {height: Math.round(r.height)}});
    }
  }

  // ---- fades ----
  const fades = findFades(doc);
  const lists = findLists(doc);
  for (const f of fades) {
    if (ignored(f.sc, 'scroll-fade')) continue;
    const sc = f.sc, key = elementKey(sc);
    const save = [sc.scrollTop, sc.scrollLeft];
    const vertical = f.edge === 'top' || f.edge === 'bottom';
    const overflows = vertical ? sc.scrollHeight > sc.clientHeight + 1 : sc.scrollWidth > sc.clientWidth + 1;
    const report = (problem, extra = {}) => out.push({rule: 'scroll-fade', keys: [key + '::' + f.edge + '-' + problem], elements: [{key, text: label(sc, (sc.textContent || '').trim())}],
      rect: page(fadeRect(f)), measured: {edge: f.edge, problem: PROBLEMS[problem], how: f.how === 'mask' ? 'mask-image' : f.pseudo ? f.pseudo : 'overlay', ...extra}});
    // A fade matters only when content sits under it: over padding it fades nothing.
    const contentUnder = () => {
      const fr = fadeRect(f);
      const kids = [...sc.children].filter((k) => { const r = k.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const edgeKid = f.edge === 'top' || f.edge === 'left' ? kids[0] : kids[kids.length - 1];
      if (!edgeKid) return false;
      const b = edgeKid.getBoundingClientRect();
      const depth = vertical ? Math.min(b.bottom, fr.bottom) - Math.max(b.top, fr.top) : Math.min(b.right, fr.right) - Math.max(b.left, fr.left);
      return depth > 4;
    };
    try {
      if (!overflows) {
        if (fadeVisible(f) && contentUnder()) report('nothing');
      } else {
        // At the start nothing is above or to the left; at the end nothing is below or to the right.
        const toStart = () => { sc.scrollTop = 0; sc.scrollLeft = 0; };
        const toEnd = () => { sc.scrollTop = sc.scrollHeight; sc.scrollLeft = sc.scrollWidth; };
        const startEdge = f.edge === 'top' || f.edge === 'left';
        (startEdge ? toStart : toEnd)();
        if (remaining(sc, f.edge) < 2 && fadeVisible(f) && contentUnder()) report(startEdge ? 'start' : 'end');
      }
      // Seamless: an overlay's solid end matches what is painted behind it.
      if (f.how === 'overlay' && f.grad) {
        const solid = f.grad.stops.filter((c) => c.a > 0.9);
        const end = solid[solid.length - 1] || solid[0];
        const behind = backgroundBehind(sc);
        if (end && distance(end, behind) > 48) report('seam', {fadeColour: css(end), background: css(behind)});
      }
      // The last item of a list in this scroller, scrolled to the end, sits clear of the fade.
      if (overflows && (f.edge === 'bottom' || f.edge === 'right')) {
        sc.scrollTop = sc.scrollHeight; sc.scrollLeft = sc.scrollWidth;
        const l = lists.find((x) => sc.contains(x.container) && x.items.length);
        const last = l ? l.items[l.items.length - 1] : sc.lastElementChild;
        const fr = fadeRect(f);
        if (last && fadeVisible(f)) {
          const b = last.getBoundingClientRect();
          const cover = vertical ? Math.min(b.bottom, fr.bottom) - Math.max(b.top, fr.top) : Math.min(b.right, fr.right) - Math.max(b.left, fr.left);
          const size = vertical ? b.height : b.width;
          if (cover > 0.4 * size && !ignored(last, 'last-item-covered')) {
            out.push({rule: 'last-item-covered', keys: [elementKey(last)], elements: [{key: elementKey(last), text: label(last, (last.textContent || '').trim())}],
              rect: page(b), measured: {by: 'a fade at the ' + f.edge, covered: Math.round((100 * cover) / Math.max(1, size)) + '%'}});
          }
        }
      }
    } finally { sc.scrollTop = save[0]; sc.scrollLeft = save[1]; }
  }

  // ---- a sticky or fixed footer over the last item of a page-level list ----
  const bars = [...doc.querySelectorAll('body *')].filter((el) => {
    const s = win.getComputedStyle(el);
    if (!/fixed|sticky/.test(s.position) || el.closest('[data-rl-overlay]')) return false;
    const r = el.getBoundingClientRect();
    return r.height > 20 && r.height < win.innerHeight / 3 && r.width > win.innerWidth / 2 && Math.abs(r.bottom - win.innerHeight) < 4;
  });
  if (bars.length) {
    const sx = win.scrollX, sy = win.scrollY;
    try {
      win.scrollTo({left: sx, top: doc.documentElement.scrollHeight, behavior: 'instant'});
      // Lists inside a fixed or sticky box do not scroll with the page.
      const pinned = (el) => { for (let n = el; n && n !== doc.body; n = n.parentElement) if (/fixed|sticky/.test(win.getComputedStyle(n).position)) return true; return false; };
      for (const l of lists) {
        if (l.scroller || l.axis === 'horizontal' || pinned(l.container)) continue;
        const last = l.items[l.items.length - 1];
        const b = last.getBoundingClientRect();
        for (const bar of bars) {
          if (bar.contains(last) || last.contains(bar)) continue;
          const r = bar.getBoundingClientRect();
          const cover = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
          if (cover > 0.4 * b.height && paintedOver(doc, bar, last) && !ignored(last, 'last-item-covered')) {
            out.push({rule: 'last-item-covered', keys: [elementKey(last)], elements: [{key: elementKey(last), text: label(last, (last.textContent || '').trim())}],
              rect: page(b), measured: {by: 'a ' + win.getComputedStyle(bar).position + ' bar (' + label(bar, (bar.textContent || '').trim()).slice(0, 30) + ')', covered: Math.round((100 * cover) / Math.max(1, b.height)) + '%'}});
          }
        }
      }
    } finally { win.scrollTo({left: sx, top: sy, behavior: 'instant'}); }
  }
  return out;
}

const PROBLEMS = {
  nothing: 'shows although nothing scrolls',
  start: 'shows at the start, where there is nothing more',
  end: 'stays at the end, where there is nothing more',
  seam: 'does not match the background behind it',
};
