// The point rules: what is wrong at one width on its own. Pure functions over a platform-neutral snapshot,
// so the web (src/core/measure.js) and Android (android/, read by `responsivelint android`) share them.
// The format is written down in docs/snapshot-format.md.

import {iconFindings} from './icons.js';

export const SNAPSHOT_FORMAT = 'responsivelint-snapshot/1';
export const MAX_MEASURES = 2500;

/** How a box hides its text, in the words the report uses. */
export const CLIP_KINDS = {
  hidden: 'overflow hidden', contain: 'contain: paint', 'clip-path': 'clip-path', clamp: 'line clamp',
  scroll: 'only by scrolling', spill: 'spills out of its box', ellipsis: 'ellipsis', maxLines: 'maxLines',
};

export const intersect = (a, b) => ({left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom)});
export const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);

/** Count lines from line boxes: boxes whose vertical centres are close belong to one line. */
export function countLines(rects) {
  const centres = rects.map((r) => (r.top + r.bottom) / 2).sort((a, b) => a - b);
  let lines = 0, last = -1e9;
  for (const c of centres) { if (c - last > 3) { lines++; last = c; } }
  return lines;
}

const bounds = (rects) => ({
  left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)),
  right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)),
});

/** URLs, paths, emails, code and words over 20 characters have to break on a narrow screen: that is the fix. */
const longToken = (text) => /[/@\\_.:=]\S|\S[/@\\_.:=]/.test(text) || text.split(/\s+/).some((w) => w.length > 20);

/** ignore is a Set (web) or an array (JSON snapshots). */
const ignores = (ignore, rule) => !!ignore && (Array.isArray(ignore) ? ignore.includes('all') || ignore.includes(rule) : ignore.has('all') || ignore.has(rule));

/**
 * Line boxes of different text elements that cover each other. texts: [{key, rects, pinned, inside, ignore}].
 * `inside(a, b)` says whether one element contains the other (the web passes DOM containment; snapshots
 * give each text its ancestors' keys in `within`).
 */
export function overlapCandidates(texts, inside = withinKeys) {
  const boxes = [];
  texts.forEach((t, i) => t.rects.forEach((r) => boxes.push({i, r})));
  boxes.sort((a, b) => a.r.top - b.r.top);
  const reported = new Set();
  const out = [];
  let start = 0;
  for (let a = 0; a < boxes.length; a++) {
    const A = boxes[a];
    while (start < a && boxes[start].r.bottom <= A.r.top) start++;
    for (let b = start; b < a; b++) {
      const B = boxes[b];
      if (A.i === B.i || B.r.bottom <= A.r.top) continue;
      const ta = texts[A.i], tb = texts[B.i];
      if (!!ta.pinned !== !!tb.pinned) continue; // a pinned header over scrolling text is a scroll position, not a layout
      if (inside(ta, tb)) continue;
      // An editable field announces its placeholder as its label, and the placeholder text sits on it:
      // one string, drawn once (iOS textView, a SwiftUI TextField with axis: .vertical).
      if ((ta.role === 'textView' || tb.role === 'textView') && ta.text === tb.text) continue;
      if (ignores(ta.ignore, 'text-overlap') || ignores(tb.ignore, 'text-overlap')) continue;
      const cut = intersect(A.r, B.r);
      const smaller = Math.min(area(A.r), area(B.r));
      const minH = Math.min(A.r.bottom - A.r.top, B.r.bottom - B.r.top);
      if (area(cut) < 0.25 * smaller || cut.bottom - cut.top < 0.4 * minH) continue;
      const pair = A.i < B.i ? A.i + ':' + B.i : B.i + ':' + A.i;
      if (reported.has(pair)) continue;
      reported.add(pair);
      out.push({ta, tb, cut, share: Math.round((100 * area(cut)) / smaller)});
    }
  }
  return out;
}

function withinKeys(a, b) {
  return (a.within || []).includes(b.key) || (b.within || []).includes(a.key);
}

/**
 * Without a renderer to ask, the text drawn later is on top: snapshots give each text its draw order in `z`.
 * Texts covered by something opaque are marked `covered` by the adapter and dropped.
 */
function confirmByOrder(list) {
  const out = [];
  for (const o of list) {
    if (o.ta.covered && o.tb.covered) continue;
    const top = (o.ta.z ?? 0) >= (o.tb.z ?? 0) ? o.ta : o.tb;
    out.push({...o, top: top.layer || {key: top.key, text: top.text.slice(0, 40), position: top.position || 'static', summary: `"${top.text.slice(0, 40)}"`}});
  }
  return out;
}

export function ignoreIndex(snap) {
  const index = new Map();
  for (const list of [snap.texts, snap.clips, snap.controls, snap.boxes, snap.icons, snap.elements, snap.overflow?.culprits]) {
    for (const item of list || []) if (item.ignore) {
      for (const rule of item.ignore) {
        if (!index.has(item.key)) index.set(item.key, new Set());
        index.get(item.key).add(rule);
      }
    }
  }
  return index;
}

export function recordFinding(index, findings, f) {
  const ignore = f.keys.flatMap((key) => [...(index.get(key) || [])]);
  if (!ignores(ignore, f.rule)) findings.push(ignore.length ? {...f, ignore} : f);
}

/**
 * snapshot: {texts, clips, controls, overflow} (see docs/snapshot-format.md). Returns {findings, measures}.
 * options.confirm(candidates) keeps the overlaps that are really painted and names the one on top.
 * options.inside(a, b) says whether one text element contains the other.
 */
export function pointFindings(snap, {confirm = confirmByOrder, inside, iconTolerance} = {}) {
  const findings = [];
  const measures = [];
  const index = ignoreIndex(snap);
  const add = (f) => recordFinding(index, findings, f);
  const texts = snap.texts || [];

  // ---- text-overlap: line boxes of different elements that cover each other ----
  for (const o of confirm(overlapCandidates(texts, inside))) {
    const {ta, tb, cut, share, top} = o;
    add({rule: 'text-overlap', keys: [ta.key, tb.key].sort(),
      elements: [{key: ta.key, text: ta.text.slice(0, 60)}, {key: tb.key, text: tb.text.slice(0, 60)}],
      rect: cut, onTop: top, measured: {overlap: share + '% of the smaller line', ...(top ? {onTop: top.summary} : {})}});
  }

  // ---- squashed-text: about one word per line ----
  // (broken-word quotes the real split when the adapter gives each line's text: "Tod" / "ay".)
  for (const t of texts) {
    const words = t.text.split(/\s+/).filter(Boolean).length;
    const lines = t.lines ?? countLines(t.rects);
    if (measures.length < MAX_MEASURES && t.text.length >= 6) {
      const rect = bounds(t.rects);
      measures.push({key: t.key, ignore: [...(index.get(t.key) || [])], kind: 'text', text: t.text.slice(0, 60), words, lines, w: Math.round(rect.right - rect.left), rect});
    }
    // Squeezed means something took the width: the lines are narrow for the window. Long words that each fill
    // a wide line (a large heading on a phone) are wrapping, not squeezed.
    const lineWidth = Math.max(...t.rects.map((r) => r.right)) - Math.min(...t.rects.map((r) => r.left));
    const narrow = !snap.width || lineWidth < 0.45 * snap.width;
    const squashed = words >= 3 && lines >= 3 && words / lines <= 1.25 && t.text.length >= 15 && narrow;
    if (squashed && !ignores(t.ignore, 'squashed-text')) {
      const rect = bounds(t.rects);
      add({rule: 'squashed-text', keys: [t.key], elements: [{key: t.key, text: t.text.slice(0, 60)}],
        rect, measured: {width: Math.round(rect.right - rect.left), lines, words}});
    } else if (!squashed && words >= 1 && lines > words && t.text.replace(/\s/g, '').length >= 4 && !longToken(t.text) && !ignores(t.ignore, 'broken-word')) {
      // More lines than words: a word was split across lines.
      const rect = bounds(t.rects);
      const split = splitWord(t.lineTexts);
      add({rule: 'broken-word', keys: [t.key], elements: [{key: t.key, text: t.text.slice(0, 60)}],
        rect, measured: {width: Math.round(rect.right - rect.left), lines, words, ...(split ? {split} : {})}});
    }
  }

  // ---- clipped-text: a box that hides part of its own text ----
  for (const c of snap.clips || []) {
    // `cut`: the adapter knows the text is cut but not by how much (iOS reads it from the accessibility audit).
    const x = c.clipsX && (c.cut || c.contentWidth > c.boxWidth + 2), y = c.clipsY && (c.cut || c.contentHeight > c.boxHeight + 2);
    if (!(x || y) || ignores(c.ignore, 'clipped-text')) continue;
    // A scroll box with a scrollbar shows that there is more, which is fine; a hidden scrollbar or a box under
    // two lines tall is not.
    if (c.kind === 'scroll' && !c.hiddenScrollbar && c.boxHeight >= 48) continue;
    const scrollNote = false;
    add({rule: 'clipped-text', keys: [c.key], elements: [{key: c.key, text: c.text}],
      rect: c.rect, ellipsis: !!c.ellipsis, note: scrollNote, kind: c.kind || 'hidden',
      measured: {cut: x && y ? 'both ways' : y ? 'vertically' : 'horizontally', ...(c.kind && c.kind !== 'hidden' ? {how: CLIP_KINDS[c.kind] || c.kind} : {}),
        contentWidth: c.contentWidth, boxWidth: c.boxWidth, contentHeight: c.contentHeight, boxHeight: c.boxHeight}});
  }

  // ---- page-overflow: the page scrolls sideways ----
  const ov = snap.overflow;
  if (ov && ov.pageWidth > ov.viewport + 1 && !ignores(ov.ignore, 'page-overflow')) {
    const culprits = ov.culprits.length ? ov.culprits.filter((c) => !ignores(index.get(c.key), 'page-overflow')) : [{key: 'body', text: 'the page', right: ov.pageWidth}];
    if (culprits.length) add({rule: 'page-overflow', keys: culprits.map((c) => c.key).sort().slice(0, 1), elements: culprits,
      rect: null, measured: {pageWidth: ov.pageWidth, viewport: ov.viewport, by: ov.pageWidth - ov.viewport}});
  }

  // ---- hidden-control: a control that takes space but cannot be seen ----
  for (const c of snap.controls || []) {
    if (measures.length < MAX_MEASURES + 500) measures.push({key: c.key, ignore: [...(index.get(c.key) || [])], kind: 'control', text: c.text, visible: c.visible, rect: c.rect});
    if (c.visible || c.exempt || ignores(c.ignore, 'hidden-control')) continue;
    add({rule: 'hidden-control', keys: [c.key], elements: [{key: c.key, text: c.text || c.tag || ''}],
      rect: c.rect, measured: {opacity: c.opacity}});
  }

  spacingFindings(snap, add);
  iconFindings(snap, add, {iconTolerance});
  return {findings, measures};
}

/** The first word broken across two lines, from each line's text: {word: 'Today', parts: ['Tod', 'ay']}. */
export function splitWord(lineTexts) {
  if (!lineTexts || lineTexts.length < 2) return null;
  for (let i = 0; i + 1 < lineTexts.length; i++) {
    const a = lineTexts[i].split(' ').pop(), b = lineTexts[i + 1].split(' ')[0];
    if (/[\p{L}\p{N}]$/u.test(a) && /^[\p{L}\p{N}]/u.test(b)) {
      const parts = [a, b];
      // A word broken over more than two lines ("T" / "o" / "d" / "a" / "y").
      for (let j = i + 2; j < lineTexts.length && lineTexts[j - 1].split(' ').length === 1; j++) {
        const c = lineTexts[j].split(' ')[0];
        if (!/^[\p{L}\p{N}]/u.test(c)) break;
        parts.push(c);
      }
      return {word: parts.join(''), parts};
    }
  }
  return null;
}

// ---- spacing: padding, alignment, rhythm and proximity ----
// These read snap.boxes (web: every shown block that holds text). The page's own structure is the reference:
// a line several siblings share, the gap most items in a list keep, the padding the CSS gives. analyze() grades a
// spacing finding present at every width as a note (the design, or at least consistent) and one that comes and
// goes with the width or a stress change as a warning.
const ign = (b, rule) => ignores(b.ignore, rule);
const r1 = (n) => Math.round(n * 10) / 10;

export function spacingFindings(snap, add) {
  const boxes = snap.boxes || [];
  if (!boxes.length) return;
  const kids = new Map();
  for (const b of boxes) if (b.parent) { if (!kids.has(b.parent)) kids.set(b.parent, []); kids.get(b.parent).push(b); }
  const vw = snap.width || 1e9;

  // Padding: text in a box with visible edges keeps inside its padding. Leaf boxes only (a card's corner badge
  // placed outside it on purpose would read as escaped text).
  for (const b of boxes) {
    if (!b.visible || b.overflow || (kids.get(b.key) || []).some((k) => k.visible) || b.rect.right - b.rect.left > 0.95 * vw) continue;
    const ins = [b.ink.top - (b.rect.top + b.border[0]), (b.rect.right - b.border[1]) - b.ink.right,
      (b.rect.bottom - b.border[2]) - b.ink.bottom, b.ink.left - (b.rect.left + b.border[3])];
    const sides = ['top', 'right', 'bottom', 'left'];
    let worst = null;
    ins.forEach((v, i) => {
      const pad = b.padding[i];
      // Past the edge; inside a third of real padding; or touching an edge drawn by a border (no padding at all).
      const over = v < -1, eaten = pad >= 6 && v < pad / 3, touching = !over && pad < 6 && v < 1.5 && b.border[i] > 0;
      if ((over || eaten || touching) && (!worst || v - pad < worst.v - worst.pad)) worst = {side: sides[i], v, pad, over, touching};
    });
    if (worst && !ign(b, 'text-past-padding')) {
      add({rule: 'text-past-padding', keys: [b.key], elements: [{key: b.key, text: b.text}], rect: b.rect,
        measured: {side: worst.side, inset: r1(worst.v), padding: r1(worst.pad), how: worst.over ? `runs ${r1(-worst.v)} px past the box's ${worst.side} edge` : worst.touching ? `touches the box's ${worst.side} border (${r1(Math.max(0, worst.v))} px)` : `sits ${r1(Math.max(0, worst.v))} px from the ${worst.side} edge, inside ${r1(worst.pad)} px of padding`}});
      continue;
    }
    // A one-line label (a button, a chip, a tab) that is not centred in its box any more.
    if (b.lines === 1 && b.rect.bottom - b.rect.top <= 3 * b.lineHeight && ins.every((v) => v >= 0) && !ign(b, 'off-center-text')) {
      const [t, , bo] = ins;
      if (Math.abs(t - bo) > Math.max(3, 0.25 * (t + bo))) add({rule: 'off-center-text', keys: [b.key], elements: [{key: b.key, text: b.text}], rect: b.rect, measured: {top: r1(t), bottom: r1(bo), how: `${r1(t)} px above the text, ${r1(bo)} px below`}});
    }
  }

  for (const [, list] of kids) {
    const stack = [...list].sort((a, b) => a.rect.top - b.rect.top);
    const stacked = stack.filter((b, i) => i === 0 || b.rect.top >= stack[i - 1].rect.bottom - 2);
    // Alignment: siblings stacked in a column share a left edge; one that is 1.5–4 px off it looks like a mistake.
    // (The edge is the box's when its edges show, else the text's.) Text that is centred or right-aligned is skipped.
    const edge = (b) => (b.visible ? b.rect.left : b.ink.left);
    const col = stacked.filter((b) => b.visible || !/center|right|end/.test(b.textAlign));
    for (const a of col) {
      if (ign(a, 'near-miss-alignment')) continue;
      const near = col.find((b) => b !== a && Math.abs(edge(a) - edge(b)) > 1.5 && Math.abs(edge(a) - edge(b)) <= 4 &&
        col.some((c) => c !== a && c !== b && Math.abs(edge(c) - edge(b)) <= 0.5));
      if (near) add({rule: 'near-miss-alignment', keys: [a.key], elements: [{key: a.key, text: a.text}, {key: near.key, text: near.text}], rect: a.rect,
        measured: {off: r1(edge(a) - edge(near)), how: `its left edge is ${r1(Math.abs(edge(a) - edge(near)))} px ${edge(a) > edge(near) ? 'right' : 'left'} of the line its siblings share`}});
    }
    // Rhythm and proximity: repeated items (same structure) stacked in a column.
    const bySig = new Map();
    for (const b of stacked) { if (!bySig.has(b.sig)) bySig.set(b.sig, []); bySig.get(b.sig).push(b); }
    for (const items of bySig.values()) {
      if (items.length < 2) continue;
      const gaps = items.slice(1).map((b, i) => b.rect.top - items[i].rect.bottom);
      const sorted = [...gaps].sort((x, y) => x - y), m = sorted[Math.floor(sorted.length / 2)];
      if (items.length >= 4 && m >= 4 && gaps.filter((g) => Math.abs(g - m) <= 1).length >= 2) {
        gaps.forEach((g, i) => {
          const it = items[i + 1];
          if (Math.abs(g - m) > Math.max(4, 0.5 * m) && !ign(it, 'uneven-spacing')) add({rule: 'uneven-spacing', keys: [it.key], elements: [{key: it.key, text: it.text}, {key: items[i].key, text: items[i].text}], rect: it.rect,
            measured: {gap: r1(g), usual: r1(m), how: `${r1(g)} px above it where the other items keep ${r1(m)} px`}});
        });
      }
      // Proximity: the parts of one item should sit closer to each other than to the next item. Items with
      // visible edges are grouped by their box (common region) instead, so they are skipped.
      if (items.some((b) => b.visible)) continue;
      let inside = 0;
      for (const it of items) {
        const parts = (kids.get(it.key) || []).sort((a, b) => a.rect.top - b.rect.top);
        for (let i = 1; i < parts.length; i++) if (parts[i].rect.top >= parts[i - 1].rect.bottom - 2) inside = Math.max(inside, parts[i].rect.top - parts[i - 1].rect.bottom);
      }
      const between = Math.min(...gaps);
      if (inside >= 6 && between <= inside && !ign(items[0], 'proximity')) add({rule: 'proximity', keys: [items[0].key], elements: items.slice(0, 2).map((b) => ({key: b.key, text: b.text})), rect: items[0].rect,
        measured: {inside: r1(inside), between: r1(between), how: `the parts of one item are up to ${r1(inside)} px apart, but items are only ${r1(between)} px apart`}});
    }
  }
}
