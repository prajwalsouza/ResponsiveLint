// One cause, one finding, for repeated items. Shared by the web report and the Android report.
import {bands} from './analyze.js';

/**
 * Items of a list or grid repeat one component (a composable, a template), so one cause shows up once per item. Findings whose keys
 * differ only in an item's position are merged into one, which names the first item and how many more.
 */
export function mergeRepeated(findings, allWidths) {
  const pattern = (f) => f.rule + '|' + (f.axis || '') + '|' + (f.underlying || '') + '|' + (f.variant?.id || '') + '|' + f.title + '|' + f.states.join(',') + '|' + f.elements.map((e) => e.key.replace(/nth-child\(\d+\)/g, 'nth-child(*)')).join('+');
  const groups = new Map();
  for (const f of findings) { const k = pattern(f); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  const rank = {error: 0, warning: 1, info: 2};
  const out = [];
  for (const list of groups.values()) {
    if (list.length === 1 || !list.every((f) => f.elements.some((e) => /nth-child/.test(e.key)))) { out.push(...list); continue; }
    list.sort((a, b) => rank[a.severity] - rank[b.severity] ||
      (a.rule === 'low-contrast' ? a.measured.ratio - b.measured.ratio : 0));
    const first = list[0];
    const union = (get) => [...new Set(list.flatMap(get))];
    const widths = union((f) => f.widths).sort((a, b) => a - b);
    out.push({...first, widths, bands: first.axis === 'font' ? first.bands : bands(widths, allWidths),
      ...(first.fontScales ? {fontScales: union((f) => f.fontScales).sort((a, b) => a - b), themes: union((f) => f.themes)} : {}),
      ...(first.sizes ? {sizes: union((f) => f.sizes), themes: union((f) => f.themes)} : {}),
      states: union((f) => f.states),
      severity: list.map((f) => f.severity).sort((a, b) => rank[a] - rank[b])[0],
      instances: list.flatMap((f) => f.instances).slice(0, 50),
      repeated: list.length, others: list.slice(1).map((f) => f.elements[0])});
  }
  return out;
}

