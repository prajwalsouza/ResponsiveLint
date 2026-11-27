// One check of the page as it is now, at the current width and state. Runs inside the page.
// Returns point findings (wrong at this width on their own) and measurements that the sweep compares
// across widths and states.
import {SKIP_TAGS, INTERACTIVE_SELECTOR, elementKey, ignoredRules, createContext, ownTextRects, countLines, intersect, area, label} from './dom.js';

const MAX_TEXT = 4000, MAX_MEASURES = 2500;

/** Which 3D and XR frameworks the page uses. */
export function detectEnvironment() {
  const w = globalThis;
  const frameworks = [];
  if (w.__THREE__) frameworks.push('three.js r' + w.__THREE__);
  if (w.AFRAME) frameworks.push('A-Frame ' + (w.AFRAME.version || ''));
  if (w.BABYLON) frameworks.push('Babylon.js ' + (w.BABYLON.Engine?.Version || ''));
  if (w.pc && w.pc.version) frameworks.push('PlayCanvas ' + w.pc.version);
  if ([...document.querySelectorAll('canvas')].some((c) => c.__r3f || c.parentElement?.__r3f)) frameworks.push('React Three Fiber');
  const contexts = w.__rlContexts || {};
  const canvases = document.querySelectorAll('canvas').length;
  return {
    frameworks: frameworks.map((f) => f.trim()),
    webgl: (contexts.webgl || 0) + (contexts.webgl2 || 0), webgpu: contexts.webgpu || 0, canvases,
    xr: !!(w.__rlXR) || (!!navigator.xr && frameworks.length > 0),
    is3D: frameworks.length > 0 || (contexts.webgl || 0) + (contexts.webgl2 || 0) + (contexts.webgpu || 0) > 0,
  };
}

export function checkNow(options = {}) {
  // Sections skipped by content-visibility: auto report estimated positions for text that is not laid out
  // there yet. The command line renders them for the measurement (the layout a reader sees on scrolling);
  // the live script, which must not change the page, skips them instead.
  let reveal = null;
  if (options.revealSkipped) {
    reveal = document.createElement('style');
    reveal.textContent = '*{content-visibility:visible!important}';
    document.head.append(reveal);
  }
  try { return measureAll(options); } finally { reveal?.remove(); }
}

function measureAll(options) {
  const ctx = createContext();
  const viewport = {width: innerWidth, height: innerHeight};
  const findings = [];
  const add = (f) => findings.push(f);
  const texts = [];
  const measures = [];

  // ---- collect text blocks ----
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  for (let el = walker.currentNode; el; el = walker.nextNode()) {
    if (texts.length >= MAX_TEXT) break;
    if (!(el instanceof HTMLElement) || SKIP_TAGS.has(el.tagName)) continue;
    if (el.closest('[data-rl-overlay]')) continue;
    const {text, rects} = ownTextRects(el, ctx);
    if (!text || !rects.length || ctx.hidden(el) || ctx.effectiveOpacity(el) < 0.05) continue;
    if (!options.revealSkipped && el.checkVisibility && !el.checkVisibility({contentVisibilityAuto: true})) continue;
    // Text clipped to a sliver (visually-hidden helpers such as screen-reader-only labels) is not visible text.
    const box = el.getBoundingClientRect();
    if (box.width <= 2 || box.height <= 2) continue;
    const ignore = ignoredRules(el);
    texts.push({el, key: elementKey(el), text, rects, ignore, pinned: ctx.isPinned(el)});
  }

  // ---- text-overlap: line boxes of different elements that cover each other ----
  const boxes = [];
  texts.forEach((t, i) => t.rects.forEach((r) => boxes.push({i, r})));
  boxes.sort((a, b) => a.r.top - b.r.top);
  const reported = new Set();
  const overlaps = [];
  let start = 0;
  for (let a = 0; a < boxes.length; a++) {
    const A = boxes[a];
    while (start < a && boxes[start].r.bottom <= A.r.top) start++;
    for (let b = start; b < a; b++) {
      const B = boxes[b];
      if (A.i === B.i || B.r.bottom <= A.r.top) continue;
      const ta = texts[A.i], tb = texts[B.i];
      if (ta.pinned !== tb.pinned) continue; // a pinned header over scrolling text is a scroll position, not a layout
      if (ta.el.contains(tb.el) || tb.el.contains(ta.el)) continue;
      if (ta.ignore.has('all') || ta.ignore.has('text-overlap') || tb.ignore.has('all') || tb.ignore.has('text-overlap')) continue;
      const cut = intersect(A.r, B.r);
      const smaller = Math.min(area(A.r), area(B.r));
      const minH = Math.min(A.r.bottom - A.r.top, B.r.bottom - B.r.top);
      if (area(cut) < 0.25 * smaller || cut.bottom - cut.top < 0.4 * minH) continue;
      const pair = A.i < B.i ? A.i + ':' + B.i : B.i + ':' + A.i;
      if (reported.has(pair)) continue;
      reported.add(pair);
      overlaps.push({ta, tb, cut, share: Math.round((100 * area(cut)) / smaller)});
    }
  }

  // ---- confirm each overlap with the browser's own paint order ----
  for (const o of confirmOverlaps(overlaps)) {
    const {ta, tb, cut, share, top} = o;
    add({rule: 'text-overlap', keys: [ta.key, tb.key].sort(),
      elements: [{key: ta.key, text: ta.text.slice(0, 60)}, {key: tb.key, text: tb.text.slice(0, 60)}],
      rect: cut, onTop: top, measured: {overlap: share + '% of the smaller line', ...(top ? {onTop: top.summary} : {})}});
  }

  // ---- squashed-text: about one word per line ----
  for (const t of texts) {
    const words = t.text.split(/\s+/).filter(Boolean).length;
    const lines = countLines(t.rects);
    if (measures.length < MAX_MEASURES && t.text.length >= 6) {
      const left = Math.min(...t.rects.map((r) => r.left)), right = Math.max(...t.rects.map((r) => r.right));
      const top = Math.min(...t.rects.map((r) => r.top)), bottom = Math.max(...t.rects.map((r) => r.bottom));
      measures.push({key: t.key, kind: 'text', text: t.text.slice(0, 60), words, lines, w: Math.round(right - left), rect: {left, top, right, bottom}});
    }
    if (t.ignore.has('all') || t.ignore.has('squashed-text')) continue;
    if (words >= 3 && lines >= 3 && words / lines <= 1.25 && t.text.length >= 15) {
      const left = Math.min(...t.rects.map((r) => r.left)), right = Math.max(...t.rects.map((r) => r.right));
      const top = Math.min(...t.rects.map((r) => r.top)), bottom = Math.max(...t.rects.map((r) => r.bottom));
      add({rule: 'squashed-text', keys: [t.key], elements: [{key: t.key, text: t.text.slice(0, 60)}],
        rect: {left, top, right, bottom}, measured: {width: Math.round(right - left), lines, words}});
    }
  }

  // ---- clipped-text: a box that hides part of its own text ----
  const seenClip = new Set();
  for (const t of texts) {
    for (let el = t.el; el && el !== document.body; el = el.parentElement) {
      const s = ctx.cs(el);
      const clipsX = s.overflowX === 'hidden' || s.overflowX === 'clip';
      const clipsY = s.overflowY === 'hidden' || s.overflowY === 'clip';
      if (!clipsX && !clipsY) continue;
      if (seenClip.has(el)) break;
      seenClip.add(el);
      if (el.clientWidth < 2 || el.clientHeight < 2 || ctx.hidden(el)) break;
      if (s.webkitLineClamp && s.webkitLineClamp !== 'none') break; // line clamping is a deliberate cut
      const over = (clipsX && el.scrollWidth > el.clientWidth + 2) || (clipsY && el.scrollHeight > el.clientHeight + 2);
      if (!over) break;
      // The box hides content and holds text: part of that text cannot be read.
      const r = el.getBoundingClientRect();
      const edge = {left: r.left + scrollX, top: r.top + scrollY, right: r.left + scrollX + el.clientWidth, bottom: r.top + scrollY + el.clientHeight};
      const ig = ignoredRules(el);
      if (!ig.has('all') && !ig.has('clipped-text')) {
        add({rule: 'clipped-text', keys: [elementKey(el)], elements: [{key: elementKey(el), text: label(el, t.text)}],
          rect: edge, ellipsis: s.textOverflow === 'ellipsis',
          measured: {contentWidth: el.scrollWidth, boxWidth: el.clientWidth, contentHeight: el.scrollHeight, boxHeight: el.clientHeight}});
      }
      break;
    }
  }

  // ---- page-overflow: the page scrolls sideways ----
  const docWidth = document.documentElement.scrollWidth;
  if (docWidth > viewport.width + 1 && !ignoredRules(document.body).has('page-overflow')) {
    const culprits = [];
    const all = document.body.querySelectorAll('*');
    for (const el of all) {
      if (culprits.length >= 5) break;
      if (!(el instanceof HTMLElement) || SKIP_TAGS.has(el.tagName) || ctx.hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right + scrollX <= viewport.width + 1 || r.width === 0) continue;
      const c = ctx.clipRect(el.parentElement);
      if (c.right <= viewport.width + 1) continue; // an ancestor clips or scrolls it
      const parent = el.parentElement.getBoundingClientRect();
      if (parent.right + scrollX > viewport.width + 1 && el.parentElement !== document.body) continue; // report the outermost
      culprits.push({key: elementKey(el), text: label(el, (el.textContent || '').trim()) || el.tagName.toLowerCase(), right: Math.round(r.right + scrollX)});
    }
    add({rule: 'page-overflow', keys: culprits.map((c) => c.key).sort().slice(0, 1), elements: culprits,
      rect: null, measured: {pageWidth: docWidth, viewport: viewport.width, by: docWidth - viewport.width}});
  }

  // ---- hidden-control: a control that takes space but cannot be seen ----
  for (const el of document.body.querySelectorAll(INTERACTIVE_SELECTOR)) {
    if (!(el instanceof HTMLElement) || el.closest('[data-rl-overlay]')) continue;
    const s = ctx.cs(el);
    if (s.display === 'none' || el.disabled) continue;
    if (el.closest('[aria-hidden=true],[inert],[hidden]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const box = {left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY};
    if (area(intersect(box, ctx.clipRect(el.parentElement))) < 4) continue; // clipped away on purpose
    const op = ctx.effectiveOpacity(el);
    // visibility: hidden and pointer-events: none also make a control unclickable, so it is properly hidden.
    // The trap is a control that can still be clicked or focused while nobody can see it.
    const invisible = op < 0.1 && s.visibility === 'visible' && s.pointerEvents !== 'none';
    if (measures.length < MAX_MEASURES + 500) measures.push({key: elementKey(el), kind: 'control', text: label(el, (el.textContent || '').trim()), visible: !invisible, rect: box});
    if (!invisible) continue;
    // A native checkbox or radio hidden behind a styled label is a common, deliberate pattern.
    if (el.matches('input[type=checkbox],input[type=radio],input[type=file],input[type=range]') && (el.labels?.length || el.closest('label'))) continue;
    const ig = ignoredRules(el);
    if (ig.has('all') || ig.has('hidden-control')) continue;
    add({rule: 'hidden-control', keys: [elementKey(el)], elements: [{key: elementKey(el), text: label(el, (el.textContent || '').trim()) || el.tagName.toLowerCase()}],
      rect: box, measured: {opacity: +op.toFixed(2)}});
  }

  return {width: viewport.width, height: viewport.height, env: detectEnvironment(), findings, measures};
}

/**
 * Ask the browser what is painted at the centre of each overlap, after z-index, positioning and stacking
 * contexts. An overlap where neither text is painted (something opaque covers both, or the text is not
 * really laid out there) is not visible and is dropped. For the rest, record which element is on top and
 * why, which is usually the fix.
 */
function confirmOverlaps(list) {
  if (!list.length) return [];
  // Hit testing skips pointer-events: none (common on toasts and overlays), so allow it for the check.
  const allow = document.createElement('style');
  allow.textContent = '*{pointer-events:auto!important}';
  document.head.append(allow);
  const sx = scrollX, sy = scrollY;
  const out = [];
  try {
    for (const o of list) {
      const cx = (o.cut.left + o.cut.right) / 2, cy = (o.cut.top + o.cut.bottom) / 2;
      const pinned = o.ta.pinned && o.tb.pinned;
      let vx = cx - scrollX, vy = cy - scrollY;
      if (!pinned && (vx < 0 || vy < 0 || vx >= innerWidth || vy >= innerHeight)) {
        window.scrollTo({left: Math.max(0, cx - innerWidth / 2), top: Math.max(0, cy - innerHeight / 2), behavior: 'instant'});
        vx = cx - scrollX; vy = cy - scrollY;
      }
      if (pinned) { vx = cx - sx; vy = cy - sy; }
      const stack = document.elementsFromPoint(vx, vy);
      const at = (el) => stack.findIndex((s) => s === el || el.contains(s));
      const ia = at(o.ta.el), ib = at(o.tb.el);
      if (ia < 0 && ib < 0) continue; // not painted here: not a visible overlap
      const topEl = ia < 0 ? o.tb.el : ib < 0 ? o.ta.el : ia <= ib ? o.ta.el : o.tb.el;
      out.push({...o, top: describeLayer(topEl)});
    }
  } finally {
    allow.remove();
    if (scrollX !== sx || scrollY !== sy) window.scrollTo({left: sx, top: sy, behavior: 'instant'});
  }
  return out;
}

/** Which element is painted on top, and the positioning that puts it there. */
function describeLayer(el) {
  let layer = el;
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.position !== 'static' || s.zIndex !== 'auto' || s.transform !== 'none') { layer = n; break; }
  }
  const s = getComputedStyle(layer);
  const parts = [s.position !== 'static' ? 'position: ' + s.position : '', s.zIndex !== 'auto' ? 'z-index: ' + s.zIndex : '', s.transform !== 'none' ? 'transformed' : ''].filter(Boolean);
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return {key: elementKey(layer), text, position: s.position, zIndex: s.zIndex, summary: `"${text}"` + (parts.length ? ' (' + parts.join(', ') + ')' : ' (normal flow)')};
}
