// Points at a finding on the page: an outline, a pointer and the finding's own label. Nothing else is written
// to the page. Used by the in-page replay (inside its frame) and by the command-line replay.

export const TOKENS = {
  error: 'hsla(358, 75%, 59%, 1)',
  warning: 'hsla(38, 92%, 50%, 1)',
  info: 'hsla(220, 9%, 46%, 1)',
  labelText: 'hsla(0, 0%, 100%, 1)',
  halo: 'hsla(0, 0%, 100%, 0.85)',
};

/** The label the highlighter shows: the finding's title and the width it is shown at. */
export const findingLabel = (finding, width) => `${finding.title} · ${width} px`;

/**
 * highlight(doc, finding, {width, rect}) scrolls the finding's element into view and draws the outline, the
 * pointer and the label. rect (page coordinates) is used when the element cannot be found. Returns
 * {found, rect, remove}.
 */
export function highlight(doc, finding, {width, rect: fallback} = {}) {
  const win = doc.defaultView;
  clearHighlight(doc);
  const els = (finding.elements || []).map((e) => { try { return doc.querySelector(e.key); } catch { return null; } });
  const main = els[0];
  if (main) {
    const b = main.getBoundingClientRect();
    const left = b.left < 0 || b.right > win.innerWidth ? Math.max(0, win.scrollX + b.left - 16) : win.scrollX;
    win.scrollTo(left, Math.max(0, win.scrollY + b.top - Math.max(48, (win.innerHeight - b.height) / 3)));
  } else if (fallback) {
    win.scrollTo(0, Math.max(0, fallback.top - win.innerHeight / 3));
  }
  const pageRect = (el) => { const b = el.getBoundingClientRect(); return {left: b.left + win.scrollX, top: b.top + win.scrollY, right: b.right + win.scrollX, bottom: b.bottom + win.scrollY}; };
  const r = main ? pageRect(main) : fallback;
  if (!r) return {found: false, rect: null, remove: () => {}};

  const color = TOKENS[finding.severity] || TOKENS.error;
  const host = doc.createElement('div');
  host.setAttribute('data-rl-overlay', 'highlight');
  host.style.cssText = 'all:initial;position:absolute;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none';
  const root = host.attachShadow({mode: 'open'});
  const box = (q, dashed) => {
    const d = doc.createElement('div');
    d.style.cssText = `position:absolute;box-sizing:border-box;left:${q.left - 3}px;top:${q.top - 3}px;width:${q.right - q.left + 6}px;height:${q.bottom - q.top + 6}px;` +
      `border:2px ${dashed ? 'dashed' : 'solid'} ${color};border-radius:4px;box-shadow:0 0 0 2px ${TOKENS.halo}`;
    d.setAttribute('part', dashed ? 'other' : 'outline');
    root.append(d);
  };
  box(r, false);
  if (els[1] && els[1] !== main) box(pageRect(els[1]), true);

  // The label goes where it covers the least page text: above the element, below it, or a line further out.
  // It stays inside the window: shifted left from the right edge, and wrapped to more lines if it is still too wide.
  const label = doc.createElement('div');
  label.setAttribute('part', 'label');
  label.textContent = findingLabel(finding, width ?? win.innerWidth);
  const maxW = Math.max(120, Math.min(420, win.innerWidth - 16));
  label.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;box-sizing:border-box;width:max-content;max-width:${maxW}px;white-space:normal;overflow-wrap:anywhere;` +
    `background:${color};color:${TOKENS.labelText};font:600 12px/1.4 system-ui,-apple-system,sans-serif;padding:3px 8px;border-radius:5px;` +
    `box-shadow:0 0 0 2px ${TOKENS.halo},0 2px 8px hsla(0, 0%, 0%, 0.25)`;
  root.append(label);
  doc.body.append(host);
  const lw = label.offsetWidth, lh = label.offsetHeight;
  const minX = win.scrollX + 8, maxX = win.scrollX + win.innerWidth - lw - 8;
  const lx = Math.max(minX, Math.min(r.left - 4, maxX));
  const gap = 15;
  const spots = [
    {left: lx, top: r.top - gap - lh, above: true}, {left: lx, top: r.bottom + gap, above: false},
    // Beside the box, when there is room in the window.
    {left: r.right + 10, top: r.top, side: true}, {left: r.left - 10 - lw, top: r.top, side: true},
    {left: lx, top: r.top - gap - lh - 2 * lh, above: true}, {left: lx, top: r.bottom + gap + 2 * lh, above: false},
  ].filter((s) => s.left >= minX && s.left <= win.scrollX + win.innerWidth - lw - 8);
  // How much page text a spot would cover: sample points, and ask what text the browser hit-tests there.
  const textAt = (cx, cy) => {
    const el = doc.elementFromPoint(cx, cy);
    if (!el || el === host) return false;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const range = doc.createRange(); range.selectNodeContents(n);
      for (const q of range.getClientRects()) if (cx >= q.left && cx <= q.right && cy >= q.top && cy <= q.bottom) return true;
    }
    return false;
  };
  const cost = (s) => {
    let n = 0;
    const top = s.top - win.scrollY, left = s.left - win.scrollX;
    if (top < 0 || top + lh > win.innerHeight) return 1000;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if (textAt(left + (i + 0.5) * lw / 6, top + (j + 0.5) * lh / 2)) n++;
    return n;
  };
  let spot = spots[0] || {left: lx, top: r.bottom + gap, above: false}, best = Infinity;
  for (const s of spots) { const c = cost(s); if (c < best) { best = c; spot = s; } if (c === 0) break; }
  label.style.left = spot.left + 'px';
  label.style.top = spot.top + 'px';
  label.style.visibility = 'visible';
  if (spot.side) return {found: !!main, rect: r, remove: () => host.remove()};
  // The pointer joins the label to the element.
  const x = Math.min(Math.max(r.left + 12, lx + 8), Math.min(lx + lw - 24, win.scrollX + win.innerWidth - 24));
  const arrow = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  arrow.setAttribute('width', '16'); arrow.setAttribute('height', '10'); arrow.setAttribute('viewBox', '0 0 16 10');
  arrow.setAttribute('part', 'pointer');
  arrow.style.cssText = `position:absolute;left:${x}px;top:${spot.above ? r.top - gap : r.bottom + 5}px;overflow:visible;${spot.above ? '' : 'transform:rotate(180deg)'}`;
  arrow.innerHTML = `<path d="M0 0 L16 0 L8 10 Z" fill="${color}"/>`;
  root.append(arrow);
  if (Math.abs(spot.top - (spot.above ? r.top - gap - lh : r.bottom + gap)) > 1) {
    // A label a line further out: a thin line from the pointer to the label.
    const line = doc.createElement('div');
    const y0 = spot.above ? spot.top + lh : r.bottom + 15, y1 = spot.above ? r.top - gap : spot.top;
    line.style.cssText = `position:absolute;left:${x + 7}px;top:${Math.min(y0, y1)}px;width:2px;height:${Math.abs(y1 - y0)}px;background:${color}`;
    root.append(line);
  }
  return {found: !!main, rect: r, remove: () => host.remove()};
}

export function clearHighlight(doc) {
  for (const el of doc.querySelectorAll('[data-rl-overlay="highlight"]')) el.remove();
}
