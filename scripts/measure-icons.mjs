// Experimental: measure the style of a set of monochrome icons on a page and flag the odd ones out.
//   node scripts/measure-icons.mjs <url> [css selector for the icons, default "#sidebar svg"]
import {chromium} from 'playwright';
import {build} from 'esbuild';
const bundle = (await build({entryPoints: [new URL('../src/icons/measure.js', import.meta.url).pathname], bundle: true, format: 'iife', globalName: 'RLIcons', write: false})).outputFiles[0].text;
const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 1280, height: 900}});
await p.goto(process.argv[2] || 'http://localhost:8764/demo/index.html'); await p.waitForTimeout(1500);
await p.addScriptTag({content: bundle}); await p.evaluate((s) => { window.__iconScope = s; }, process.argv[3] || '#sidebar svg');
const rows = await p.evaluate(() => {
  const items = [];
  for (const svg of document.querySelectorAll(window.__iconScope || 'nav svg, aside svg, [role=toolbar] svg')) {
    const btn = svg.closest('button, a, [role=link]');
    const name = (btn?.getAttribute('aria-label') || btn?.title || btn?.textContent || '').trim().slice(0, 28);
    const m = RLIcons.measureIcon(svg); if (m) items.push({name, m});
  }
  return RLIcons.iconOutliers(items);
});
console.log('icon'.padEnd(30), 'ink   stroke  holes  size   detail   | vs median: ink  stroke size   odd');
for (const r of rows) console.log(r.name.padEnd(30), String(r.m.ink).padEnd(5), String(r.m.stroke).padEnd(7), String(r.m.holes).padEnd(6), String(r.m.size).padEnd(6), String(r.m.detail).padEnd(8), '|', [r.rel.ink, r.rel.stroke, r.rel.size].map((z) => (z + '×').padStart(6)).join(' '), ' ', r.off.join(','));
await b.close();
