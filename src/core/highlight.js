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

  // The pointer sits above the element, or below it when there is no room above.
  const above = r.top - win.scrollY > 56 || r.top > 56;
  const x = Math.min(Math.max(r.left + 12, 12), win.scrollX + win.innerWidth - 24);
  const arrow = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  arrow.setAttribute('width', '16'); arrow.setAttribute('height', '10'); arrow.setAttribute('viewBox', '0 0 16 10');
  arrow.setAttribute('part', 'pointer');
  arrow.style.cssText = `position:absolute;left:${x}px;top:${above ? r.top - 15 : r.bottom + 5}px;overflow:visible;${above ? '' : 'transform:rotate(180deg)'}`;
  arrow.innerHTML = `<path d="M0 0 L16 0 L8 10 Z" fill="${color}"/>`;
  root.append(arrow);
  const label = doc.createElement('div');
  label.setAttribute('part', 'label');
  label.textContent = findingLabel(finding, width ?? win.innerWidth);
  label.style.cssText = `position:absolute;left:${Math.max(4, x - 8)}px;top:${above ? r.top - 15 : r.bottom + 15}px;transform:${above ? 'translateY(-100%)' : 'none'};` +
    `max-width:${Math.max(160, win.innerWidth - 24)}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;` +
    `background:${color};color:${TOKENS.labelText};font:600 12px/1.4 system-ui,-apple-system,sans-serif;padding:3px 8px;border-radius:5px`;
  root.append(label);
  doc.body.append(host);
  return {found: !!main, rect: r, remove: () => host.remove()};
}

export function clearHighlight(doc) {
  for (const el of doc.querySelectorAll('[data-rl-overlay="highlight"]')) el.remove();
}
