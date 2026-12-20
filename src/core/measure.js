// One check of the page as it is now, at the current width and state. Runs inside the page.
// Returns point findings (wrong at this width on their own) and measurements that the sweep compares
// across widths and states.
import {SKIP_TAGS, INTERACTIVE_SELECTOR, elementKey, ignoredRules, createContext, ownTextRects, intersect, area, label} from './dom.js';
import {pointFindings, SNAPSHOT_FORMAT, countLines} from './rules.js';
import {listFindings} from './lists.js';

const MAX_TEXT = 4000;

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
  const snap = webSnapshot(options);
  const {findings, measures} = pointFindings(snap, {iconTolerance: options.iconTolerance, confirm: confirmOverlaps, inside: (a, b) => a.el.contains(b.el) || b.el.contains(a.el)});
  // Lists and scroll edges (web only): rows that neither wrap nor scroll, fades, covered last items.
  try {
    const lists = listFindings(document);
    // A row of items that neither wraps nor scrolls also cuts its labels: report the row once.
    const rows = new Set(lists.filter((f) => f.rule === 'list-overflow').map((f) => f.keys[0]));
    for (let i = findings.length - 1; i >= 0; i--) if (findings[i].rule === 'clipped-text' && rows.has(findings[i].keys[0])) findings.splice(i, 1);
    findings.push(...lists);
  } catch { /* a page that fights scrolling: skip these checks */ }
  return {width: snap.width, height: snap.height, env: detectEnvironment(), findings, measures, pressure: pressureOf(snap)};
}

/**
 * How full each clipping box is: the text's size over the box's, along the axes it clips (width only for text
 * that does not wrap). Above 1 the text is cut. Text growth multiplies, so these predict combinations.
 */
export function pressureOf(snap) {
  const out = {};
  for (const c of snap.clips || []) {
    let r = 0;
    if (c.nowrap) { if (c.clipsX && c.boxWidth > 0) r = c.textWidth / c.boxWidth; }
    else if (c.clipsY && c.boxHeight > 0 && c.kind !== 'scroll') {
      // Wrapping text fills a box that grows with it exactly: only a box with its own height says how full it is.
      const y = c.textHeight / c.boxHeight;
      if (y < 0.97 || y > 1.02) r = y;
    }
    if (r >= 0.3) out[c.key] = Math.round(r * 1000) / 1000;
  }
  return out;
}

/**
 * Whether the browser draws the element. Text inside a closed <details> (other than its summary) still has line
 * boxes and client rects in Chrome but is not painted, and neither is text under visibility: hidden. Sections
 * skipped by content-visibility: auto count as shown when the command line reveals them for measuring.
 */
export function shown(el, revealSkipped = false) {
  const closed = el.closest('details:not([open])');
  if (closed && ![...closed.children].some((c) => c.tagName === 'SUMMARY' && c.contains(el))) return false;
  if (el.checkVisibility && !el.checkVisibility({visibilityProperty: true, contentVisibilityAuto: !revealSkipped})) return false;
  return true;
}

/**
 * Boxes for the spacing rules (padding, alignment, rhythm, proximity): every shown block-level element that holds
 * text, with its border box, padding, the extent of the text it draws (ink), whether its edges can be seen
 * (background, border or shadow), its parent and a structural signature for finding repeated items.
 */
function spacingBoxes(ctx, options = {}) {
  const out = [];
  const keyOf = new Map();
  const keyFor = (el) => { let k = keyOf.get(el); if (!k) { k = elementKey(el); keyOf.set(el, k); } return k; };
  const transparent = /rgba\(0, 0, 0, 0\)|transparent/;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  for (let el = walker.nextNode(); el && out.length < 600; el = walker.nextNode()) {
    if (!(el instanceof HTMLElement) || SKIP_TAGS.has(el.tagName) || el.closest('[data-rl-overlay],svg,math')) continue;
    const s = ctx.cs(el);
    if (s.display === 'none' || s.display === 'contents' || s.display === 'inline' || s.position === 'fixed') continue;
    if (!(el.textContent || '').trim() || ctx.hidden(el) || ctx.effectiveOpacity(el) < 0.05 || !shown(el, options.revealSkipped)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const ink = textExtent(el);
    if (!ink) continue;
    const px = (v) => parseFloat(v) || 0;
    const visible = (!transparent.test(s.backgroundColor) && s.backgroundColor !== '') || s.backgroundImage !== 'none' ||
      ['Top', 'Right', 'Bottom', 'Left'].some((side) => px(s['border' + side + 'Width']) > 0 && s['border' + side + 'Style'] !== 'none' && !transparent.test(s['border' + side + 'Color'])) || (s.boxShadow && s.boxShadow !== 'none');
    const parent = el.parentElement && el.parentElement !== document.body ? keyFor(el.parentElement) : null;
    const classes = [...el.classList].filter((c) => !/active|current|selected|open|hover|focus|is-|has-/.test(c)).sort().join('.');
    const lh = px(s.lineHeight) || px(s.fontSize) * 1.2;
    out.push({key: keyFor(el), parent, tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), sig: el.tagName + '.' + classes + '>' + [...el.children].map((c) => c.tagName).join(','),
      rect: {left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY},
      border: [px(s.borderTopWidth), px(s.borderRightWidth), px(s.borderBottomWidth), px(s.borderLeftWidth)],
      padding: [px(s.paddingTop), px(s.paddingRight), px(s.paddingBottom), px(s.paddingLeft)],
      ink, visible: !!visible, lineHeight: lh, lines: Math.max(1, Math.round((ink.bottom - ink.top) / Math.max(1, lh))),
      textAlign: s.textAlign, display: s.display, overflow: s.overflowX !== 'visible' || s.overflowY !== 'visible', ignore: ignoredRules(el)});
  }
  return out;
}

/** What each line of an element's own text says: characters grouped by the line box they sit on. */
function lineTexts(el) {
  const out = [];
  let top = null;
  for (const node of el.childNodes) {
    if (node.nodeType !== 3) continue;
    const range = document.createRange();
    for (let i = 0; i < node.textContent.length && i < 400; i++) {
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      const ch = node.textContent[i];
      if (!r || r.width === 0) { if (out.length) out[out.length - 1] += ch; continue; }
      if (top === null || r.top > top + r.height / 2) { out.push(''); top = r.top; }
      out[out.length - 1] += ch;
    }
  }
  return out.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/**
 * The web adapter: read the page into the platform-neutral snapshot the rules consume (docs/snapshot-format.md).
 * Texts keep their element (`el`) so overlaps can be confirmed with the browser's paint order.
 */
export function webSnapshot(options = {}) {
  const ctx = createContext();
  const viewport = {width: innerWidth, height: innerHeight};
  const texts = [];

  // ---- text blocks ----
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  for (let el = walker.currentNode; el; el = walker.nextNode()) {
    if (texts.length >= MAX_TEXT) break;
    if (!(el instanceof HTMLElement) || SKIP_TAGS.has(el.tagName)) continue;
    if (el.closest('[data-rl-overlay]')) continue;
    const {text, rects} = ownTextRects(el, ctx);
    if (!text || !rects.length || ctx.hidden(el) || ctx.effectiveOpacity(el) < 0.05) continue;
    if (!shown(el, options.revealSkipped)) continue;
    // Text clipped to a sliver (visually-hidden helpers such as screen-reader-only labels) is not visible text.
    const box = el.getBoundingClientRect();
    if (box.width <= 2 || box.height <= 2) continue;
    const rec = {el, key: elementKey(el), text, rects, ignore: ignoredRules(el), pinned: ctx.isPinned(el)};
    // More lines than words: a word may be split. Keep what each line says, so the finding can quote the split.
    if (countLines(rects) > text.split(/\s+/).filter(Boolean).length) rec.lineTexts = lineTexts(el);
    texts.push(rec);
  }

  // ---- boxes that cut or spill their text ----
  // For each text, the first ancestor that clips it (overflow hidden or clip, contain: paint, clip-path), scrolls
  // it (overflow auto or scroll) or lets it spill out of a visible fixed-size box (overflow: visible). Overflow
  // is measured from the text itself, so an image or other child that overflows the same box does not count.
  const clips = [];
  const seenClip = new Set();
  const lineClamped = (s) => s.webkitLineClamp && s.webkitLineClamp !== 'none';
  const visibleBox = (s) => (s.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) || parseFloat(s.borderTopWidth) > 0 || parseFloat(s.borderBottomWidth) > 0 || s.backgroundImage !== 'none';
  for (const t of texts) {
    let depth = 0;
    for (let el = t.el; el && el !== document.body; el = el.parentElement, depth++) {
      const s = ctx.cs(el);
      const hidX = s.overflowX === 'hidden' || s.overflowX === 'clip', hidY = s.overflowY === 'hidden' || s.overflowY === 'clip';
      const scrX = s.overflowX === 'auto' || s.overflowX === 'scroll', scrY = s.overflowY === 'auto' || s.overflowY === 'scroll';
      const contain = /paint|strict|content/.test(s.contain || '');
      const inset = /^inset\(/.test(s.clipPath || '');
      const clamp = lineClamped(s);
      let kind = null;
      if (clamp) kind = 'clamp';
      else if (hidX || hidY || contain || inset) kind = contain && !hidX && !hidY ? 'contain' : inset && !hidX && !hidY ? 'clip-path' : 'hidden';
      else if (scrX || scrY) kind = 'scroll';
      else if (depth <= 2 && visibleBox(s) && el.scrollHeight > el.clientHeight + 2 && el.clientHeight >= 8) kind = 'spill';
      if (!kind) continue;
      if (seenClip.has(el)) break;
      seenClip.add(el);
      if (el.clientWidth < 2 || el.clientHeight < 2 || ctx.hidden(el)) break;
      const r = el.getBoundingClientRect();
      const box = {left: r.left + scrollX + el.clientLeft, top: r.top + scrollY + el.clientTop};
      box.right = box.left + el.clientWidth; box.bottom = box.top + el.clientHeight;
      // clip-path: inset(top right bottom left) in px narrows the visible box.
      if (kind === 'clip-path') {
        const v = (s.clipPath.match(/^inset\(([^)]*)\)/)?.[1] || '').split(/\s+/).filter((x) => /px$|^0$/.test(x)).map(parseFloat);
        if (v.length) {
          const [t0, r0 = t0, b0 = t0, l0 = r0] = v;
          box.top += t0; box.right -= r0; box.bottom -= b0; box.left += l0;
        }
      }
      const ext = textExtent(el);
      if (!ext) break;
      const contentWidth = Math.round(Math.max(ext.right, box.right) - Math.min(ext.left, box.left));
      const contentHeight = Math.round(Math.max(ext.bottom, box.bottom) - Math.min(ext.top, box.top));
      const axes = kind === 'clamp' || kind === 'spill' ? [false, true] : kind === 'scroll' ? [scrX, scrY] : kind === 'hidden' ? [hidX, hidY] : [true, true];
      // A scrollbar that takes no room is hidden (scrollbar-width: none or ::-webkit-scrollbar), so nothing shows the
      // text is there.
      // Overlay scrollbars (macOS, phones) take no room either, so compare with a probe that has default scrollbars.
      const bar = el.offsetWidth - el.clientWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
      // A fade at the edge (a mask-image gradient) is the cue that there is more, in place of a scrollbar.
      const faded = /gradient/.test((s.maskImage || '') + (s.webkitMaskImage || ''));
      const hiddenBar = !faded && (s.scrollbarWidth === 'none' || (platformScrollbar() > 0 && bar < 1));
      clips.push({key: elementKey(el), text: label(el, t.text), kind, clipsX: axes[0], clipsY: axes[1],
        ellipsis: s.textOverflow === 'ellipsis' || clamp, hiddenScrollbar: kind === 'scroll' && hiddenBar && el.scrollHeight > el.clientHeight + 2,
        rect: {left: r.left + scrollX, top: r.top + scrollY, right: r.left + scrollX + el.clientWidth, bottom: r.top + scrollY + el.clientHeight},
        contentWidth, boxWidth: Math.round(box.right - box.left), contentHeight, boxHeight: Math.round(box.bottom - box.top), ignore: ignoredRules(el),
        // How full the box is, for predicting what a combination of changes does (--combine smart).
        textWidth: Math.round(ext.right - ext.left), textHeight: Math.round(ext.bottom - ext.top), nowrap: /nowrap|pre/.test(ctx.cs(t.el).whiteSpace || s.whiteSpace || '')});
      break;
    }
  }

  // ---- the page scrolls sideways: the outermost elements past the right edge ----
  let overflow = null;
  const docWidth = document.documentElement.scrollWidth;
  if (docWidth > viewport.width + 1 && !ignoredRules(document.body).has('page-overflow')) {
    const culprits = [];
    for (const el of document.body.querySelectorAll('*')) {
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
    // Text can spill past the edge from a box that itself fits (white-space: nowrap): name that text.
    if (!culprits.length) {
      for (const t of texts) {
        const right = Math.max(...t.rects.map((r) => r.right));
        if (right > viewport.width + 1 && culprits.length < 5) culprits.push({key: t.key, text: t.text.slice(0, 60), right: Math.round(right)});
      }
    }
    overflow = {pageWidth: docWidth, viewport: viewport.width, culprits};
  }

  // ---- controls: laid out, and whether anyone can see them ----
  const controls = [];
  for (const el of document.body.querySelectorAll(INTERACTIVE_SELECTOR)) {
    if (!(el instanceof HTMLElement) || el.closest('[data-rl-overlay]')) continue;
    const s = ctx.cs(el);
    if (s.display === 'none' || el.disabled) continue;
    if (el.closest('[aria-hidden=true],[inert],[hidden]')) continue;
    if (!shown(el, options.revealSkipped)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const box = {left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY};
    if (area(intersect(box, ctx.clipRect(el.parentElement))) < 4) continue; // clipped away on purpose
    const op = ctx.effectiveOpacity(el);
    // visibility: hidden and pointer-events: none also make a control unclickable, so it is properly hidden.
    // The trap is a control that can still be clicked or focused while nobody can see it.
    const invisible = op < 0.1 && s.visibility === 'visible' && s.pointerEvents !== 'none';
    // A native checkbox or radio hidden behind a styled label is a common, deliberate pattern.
    const exempt = invisible && el.matches('input[type=checkbox],input[type=radio],input[type=file],input[type=range]') && !!(el.labels?.length || el.closest('label'));
    controls.push({key: elementKey(el), text: label(el, (el.textContent || '').trim()), tag: el.tagName.toLowerCase(),
      visible: !invisible, exempt, opacity: +op.toFixed(2), rect: box, ignore: ignoredRules(el)});
  }

  return {format: SNAPSHOT_FORMAT, platform: 'web', width: viewport.width, height: viewport.height, texts, clips, controls, overflow, boxes: spacingBoxes(ctx, options), icons: webIcons(ctx, options)};
}

/**
 * Icons, for icon-size-inconsistency: inline SVGs, small images and icon-font glyphs (one private-use character).
 * The glyph box is the drawn box; the weight is the SVG stroke width as drawn, when the icon is stroked.
 */
export function webIcons(ctx, options = {}) {
  const out = [];
  const pua = /^[\uE000-\uF8FF]$|^[\u{F0000}-\u{FFFFD}]$/u;
  for (const el of document.body.querySelectorAll('svg, img, i, span')) {
    if (out.length >= 400) break;
    if (el.closest('[data-rl-overlay]') || (el.tagName.toLowerCase() === 'svg' && el.parentElement?.closest('svg'))) continue;
    const tag = el.tagName.toLowerCase();
    if ((tag === 'i' || tag === 'span') && !(el.childElementCount === 0 && pua.test((el.textContent || '').trim()))) continue;
    if (ctx.hidden(el) || ctx.effectiveOpacity(el) < 0.05 || !shown(el, options.revealSkipped)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.width > 64 || r.height > 64) continue;
    const box = {left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY};
    let stroke = null, name = null;
    if (tag === 'svg') {
      const shape = el.querySelector('path,circle,rect,line,polyline,polygon,ellipse');
      const cs = shape && getComputedStyle(shape);
      const vb = el.viewBox?.baseVal;
      if (cs && cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0) stroke = parseFloat(cs.strokeWidth) * (vb && vb.width ? r.width / vb.width : 1);
      name = el.querySelector('use')?.getAttribute('href') || null;
    } else if (tag === 'img') name = (el.getAttribute('src') || '').split('/').pop().split('?')[0] || null;
    else name = 'glyph-' + (el.textContent || '').trim().codePointAt(0).toString(16);
    const host = el.closest('button,a,[role=button]');
    out.push({key: elementKey(el), text: label(host || el, '').slice(0, 40) || el.getAttribute('aria-label') || el.getAttribute('alt') || '',
      rect: box, ...(stroke ? {stroke: Math.round(stroke * 100) / 100} : {}), ...(name ? {name} : {}), ignore: ignoredRules(el)});
  }
  return out;
}

let probeWidth = null;
/** The width the platform gives a scrollbar (0 with overlay scrollbars). */
function platformScrollbar() {
  if (probeWidth != null) return probeWidth;
  const d = document.createElement('div');
  d.setAttribute('data-rl-overlay', 'probe');
  d.style.cssText = 'position:absolute;top:-999px;width:100px;height:100px;overflow:scroll;visibility:hidden';
  document.body.append(d);
  probeWidth = d.offsetWidth - d.clientWidth;
  d.remove();
  return probeWidth;
}

/** The box around every line of text inside el, uncut (what the text needs), or null when it has no text. */
function textExtent(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let out = null, n = 0;
  // Text inside a nested box that clips or scrolls belongs to that box: its overflow is that box's business.
  const nested = (node) => {
    for (let e = node.parentElement; e && e !== el; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') return true;
    }
    return false;
  };
  for (let node = walker.nextNode(); node && n < 300; node = walker.nextNode()) {
    // Text the browser does not show (a closed <details>, visibility: hidden) still has line boxes: skip it.
    const host = node.parentElement;
    if (!node.textContent.trim() || nested(node)) continue;
    if (host.closest('details:not([open])') && !host.closest('summary')) continue;
    if (host.checkVisibility && !host.checkVisibility({visibilityProperty: true, contentVisibilityAuto: false})) continue;
    n++;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const d = {left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY};
      out = out ? {left: Math.min(out.left, d.left), top: Math.min(out.top, d.top), right: Math.max(out.right, d.right), bottom: Math.max(out.bottom, d.bottom)} : d;
    }
  }
  return out;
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
