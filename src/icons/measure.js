// Icon style measures for monochrome SVG icons, computed from the rendered shape (not the file).
// Each icon is drawn at the same scale it uses on screen (its viewBox fitted into a square), then measured:
//   ink        share of the square covered by the icon (visual weight)
//   stroke     typical line thickness from a distance transform, as a share of the square
//   evenness   how much local line thickness varies (low for icons drawn with one even stroke)
//   holes      share of the icon's silhouette that is enclosed empty space (outline icons have more)
//   size       share of the square taken by the icon's bounding box (optical size and padding)
//   detail     outline length squared ÷ area (more parts and corners give a higher number)
export function measureIcon(svg, N = 160) {
  const vb = (svg.getAttribute('viewBox') || '0 0 24 24').split(/[\s,]+/).map(Number);
  const [x0, y0, w, h] = vb;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const s = N / Math.max(w, h);
  g.translate((N - w * s) / 2, (N - h * s) / 2); g.scale(s, s); g.translate(-x0, -y0);
  for (const el of svg.querySelectorAll('path,circle,rect,polygon,polyline,ellipse,line')) {
    const d = el.tagName === 'path' ? el.getAttribute('d') : null;
    const cs = getComputedStyle(el);
    const p = d ? new Path2D(d) : null;
    if (!p) continue;
    if (cs.fill !== 'none') { g.fillStyle = '#000'; g.fill(p, el.getAttribute('fill-rule') || cs.fillRule || 'nonzero'); }
    if (cs.stroke && cs.stroke !== 'none') { g.lineWidth = parseFloat(cs.strokeWidth) || 1; g.strokeStyle = '#000'; g.stroke(p); }
  }
  return maskMetrics(g.getImageData(0, 0, N, N).data, N);
}

/** Draw one character in a font at a fixed size, so strokes are comparable across letters. */
export function measureGlyph(char, font, N = 400) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000';
  g.fillText(char, N / 2, N * 0.78);
  return maskMetrics(g.getImageData(0, 0, N, N).data, N);
}

/** Measures of a black shape on a square canvas. */
export function maskMetrics(px, N) {
  const ink = new Uint8Array(N * N);
  let area = 0, minx = N, miny = N, maxx = -1, maxy = -1;
  for (let i = 0; i < N * N; i++) if (px[i * 4 + 3] > 127) { ink[i] = 1; area++; const x = i % N, y = (i / N) | 0; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; }
  if (!area) return null;
  let edge = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (!ink[i]) continue;
    if (x === 0 || !ink[i - 1]) edge++; if (x === N - 1 || !ink[i + 1]) edge++;
    if (y === 0 || !ink[i - N]) edge++; if (y === N - 1 || !ink[i + N]) edge++;
  }
  const seen = new Uint8Array(N * N); const q = [];
  for (let k = 0; k < N; k++) for (const i of [k, (N - 1) * N + k, k * N, k * N + N - 1]) if (!ink[i] && !seen[i]) { seen[i] = 1; q.push(i); }
  while (q.length) { const i = q.pop(); const x = i % N; for (const j of [i - 1, i + 1, i - N, i + N]) { if (j < 0 || j >= N * N || seen[j] || ink[j]) continue; if ((j === i - 1 && x === 0) || (j === i + 1 && x === N - 1)) continue; seen[j] = 1; q.push(j); } }
  let holes = 0; for (let i = 0; i < N * N; i++) if (!ink[i] && !seen[i]) holes++;
  const {width, spread} = strokeProfile(ink, N);
  return {
    ink: +(area / (N * N)).toFixed(3),
    stroke: +(width / N).toFixed(4),          // typical line thickness (distance transform), share of the square
    evenness: +spread.toFixed(2),             // spread of local thickness ÷ typical thickness: low = even lines
    holes: +(holes / (holes + area)).toFixed(3),
    size: +(((maxx - minx + 1) * (maxy - miny + 1)) / (N * N)).toFixed(3),
    detail: +((edge * edge) / area / 100).toFixed(2),
  };
}

/**
 * Local line thickness. A chamfer distance transform gives each ink pixel its distance to the background;
 * pixels on the centre line of a stroke are local maxima, and twice their distance is the stroke's width
 * there. The median is the typical width; the interquartile range divided by it says how even the lines are.
 */
export function strokeProfile(ink, N) {
  const INF = 1e9, d = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) d[i] = ink[i] ? INF : 0;
  const a = 1, b = Math.SQRT2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!d[i]) continue;
    let v = d[i]; if (x > 0) v = Math.min(v, d[i - 1] + a); else v = Math.min(v, a); if (y > 0) { v = Math.min(v, d[i - N] + a); if (x > 0) v = Math.min(v, d[i - N - 1] + b); if (x < N - 1) v = Math.min(v, d[i - N + 1] + b); } else v = Math.min(v, a); d[i] = v; }
  for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) { const i = y * N + x; if (!d[i]) continue;
    let v = d[i]; if (x < N - 1) v = Math.min(v, d[i + 1] + a); if (y < N - 1) { v = Math.min(v, d[i + N] + a); if (x < N - 1) v = Math.min(v, d[i + N + 1] + b); if (x > 0) v = Math.min(v, d[i + N - 1] + b); } d[i] = v; }
  const ridge = [];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; const v = d[i]; if (v < 1) continue;
    if (v >= d[i - 1] && v >= d[i + 1] && v >= d[i - N] && v >= d[i + N] && v >= d[i - N - 1] && v >= d[i - N + 1] && v >= d[i + N - 1] && v >= d[i + N + 1]) ridge.push(2 * v); }
  if (!ridge.length) return {width: 0, spread: 0};
  ridge.sort((x, y) => x - y);
  const at = (p) => ridge[Math.min(ridge.length - 1, Math.floor(p * ridge.length))];
  const width = at(0.5);
  return {width, spread: (at(0.75) - at(0.25)) / width};
}

/**
 * The odd ones out in a set. Small sets make statistics fragile, so an icon is flagged on a measure when it is
 * far from the set's median in robust units (with a minimum spread per measure) and also differs from the
 * median by a clear ratio, which is what a designer notices.
 */
// Style measures say how a shape is drawn; shape measures say what it depicts (a magnifier has a hole, an "l"
// is narrow). Only style measures decide whether an icon or letter belongs to a set.
export const STYLE = ['stroke'];
export const SHAPE = ['ink', 'evenness', 'holes', 'size', 'detail'];

export function iconOutliers(items, {limit = 3, ratio = 0.88, keys = STYLE} = {}) {
  const floor = {ink: 0.03, stroke: 0.002, evenness: 0.1, holes: 0.08, size: 0.06, detail: 0.2};
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const stats = Object.fromEntries(keys.map((k) => { const v = items.map((i) => i.m[k]); const m = med(v); const mad = Math.max(med(v.map((x) => Math.abs(x - m))) * 1.4826, floor[k]); return [k, {m, mad}]; }));
  return items.map((i) => {
    const z = Object.fromEntries(keys.map((k) => [k, +((i.m[k] - stats[k].m) / stats[k].mad).toFixed(1)]));
    const rel = Object.fromEntries(keys.map((k) => [k, stats[k].m ? +(i.m[k] / stats[k].m).toFixed(2) : 1]));
    const off = keys.filter((k) => Math.abs(z[k]) > limit && (k === 'holes' ? Math.abs(i.m[k] - stats[k].m) > 0.2 : rel[k] < ratio || rel[k] > 1 / ratio));
    return {...i, z, rel, off};
  });
}
