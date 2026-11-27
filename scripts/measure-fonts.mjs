// Experimental: how consistent are a font's letters on the icon-style measures? A well-made font should keep
// stroke width steady across letters while ink and holes vary with the letter's shape.
//   node scripts/measure-fonts.mjs [url that loads the fonts]
import {chromium} from 'playwright';
import {build} from 'esbuild';
const bundle = (await build({entryPoints: [new URL('../src/icons/measure.js', import.meta.url).pathname], bundle: true, format: 'iife', globalName: 'RLIcons', write: false})).outputFiles[0].text;
const b = await chromium.launch(); const p = await b.newPage();
await p.goto(process.argv[2] || 'http://localhost:8764/demo/index.html'); await p.waitForTimeout(1500);
await p.addScriptTag({content: bundle});
const out = await p.evaluate(async () => {
  const lower = 'abcdefghijklmnopqrstuvwxyz'.split(''), upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  await document.fonts.load('600 275px Poppins', 'abc');
  const fonts = {'Poppins 500': '500 275px Poppins', 'Poppins 700': '700 275px Poppins', 'Georgia': '400 275px Georgia', 'Helvetica': '400 275px Helvetica', 'Courier New': '400 275px "Courier New"'};
  await Promise.all(Object.values(fonts).map((f) => document.fonts.load(f, 'abc')));
  const loaded = Object.fromEntries(Object.entries(fonts).map(([k, f]) => [k, document.fonts.check(f)]));
  const keys = ['ink', 'stroke', 'evenness', 'holes', 'size'];
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const spread = (v) => { const m = med(v); return m ? med(v.map((x) => Math.abs(x - m))) * 1.4826 / m : 0; };
  const summary = (items) => Object.fromEntries(keys.map((k) => [k, {median: med(items.map((i) => i.m[k])), spread: +spread(items.map((i) => i.m[k])).toFixed(2)}]));
  const set = (chars, font) => chars.map((c) => ({name: c, m: RLIcons.measureGlyph(c, font)})).filter((x) => x.m);
  const res = {loaded, fonts: {}};
  for (const [k, f] of Object.entries(fonts)) res.fonts[k] = {lower: summary(set(lower, f)), upper: summary(set(upper, f))};
  // Mixed alphabets: Poppins with a few letters from another font or weight. Does the outlier check find them?
  const mix = (others, font) => lower.map((c) => ({name: others.includes(c) ? c + '*' : c, m: RLIcons.measureGlyph(c, others.includes(c) ? font : fonts['Poppins 500'])}));
  const flagged = (items) => RLIcons.iconOutliers(items, {keys: ['stroke']}).filter((r) => r.off.length).map((r) => r.name + '(' + r.off.join(',') + ')');
  res.mixed = {
    'Poppins alone': flagged(set(lower, fonts['Poppins 500'])),
    'c e s from Georgia': flagged(mix(['c', 'e', 's'], fonts.Georgia)),
    'c e s from Poppins 700': flagged(mix(['c', 'e', 's'], fonts['Poppins 700'])),
    'c e s from Courier New': flagged(mix(['c', 'e', 's'], fonts['Courier New'])),
    'c e s from Helvetica': flagged(mix(['c', 'e', 's'], fonts.Helvetica)),
    'c e s from Poppins 600': flagged(mix(['c', 'e', 's'], '600 275px Poppins')),
  };
  // TraceCite's sidebar icons on the same measures, for comparison.
  const icons = [...document.querySelectorAll('#sidebar svg')].map((svg) => ({name: 'icon', m: RLIcons.measureIcon(svg)})).filter((x) => x.m);
  res.icons = summary(icons);
  return res;
});
console.log('fonts loaded:', JSON.stringify(out.loaded));
console.log('\nSpread across letters (robust, 0 = identical; lower is more consistent)');
console.log('font'.padEnd(14), 'case ', 'stroke  evenness  ink    holes  size  | median stroke');
for (const [f, v] of Object.entries(out.fonts)) for (const c of ['lower', 'upper'])
  console.log(f.padEnd(14), c.padEnd(5), String(v[c].stroke.spread).padEnd(7), String(v[c].evenness.spread).padEnd(9), String(v[c].ink.spread).padEnd(6), String(v[c].holes.spread).padEnd(6), String(v[c].size.spread).padEnd(5), '|', v[c].stroke.median);
console.log('TraceCite icons', ' '.repeat(4), String(out.icons.stroke.spread).padEnd(7), String(out.icons.evenness.spread).padEnd(9), String(out.icons.ink.spread).padEnd(6), String(out.icons.holes.spread).padEnd(6), String(out.icons.size.spread).padEnd(5), '|', out.icons.stroke.median);
console.log('\nOdd letters found (* = swapped in)');
for (const [k, v] of Object.entries(out.mixed)) console.log(k.padEnd(24), v.join(' ') || '(none)');
await b.close();
