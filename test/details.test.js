// Text the browser does not draw is not measured: a closed <details> keeps line boxes in Chrome but paints nothing.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {check} from '../src/cli/run.js';
import {serveFolder} from '../src/cli/server.js';

let server;
before(async () => { server = await serveFolder('.'); });
after(() => server.close());

test('text in a closed <details> is not drawn, so it overlaps nothing, in the sweep and under stress', async () => {
  const r = await check(server.url + 'fixtures/details/index.html', {from: 320, to: 960, step: 320, states: 0, textSizes: [150], itemCounts: [3]});
  const bad = r.findings.filter((f) => f.elements.some((e) => /#closed/.test(e.key) || /passage/.test(e.text || '')));
  assert.deepEqual(bad.map((f) => [f.rule, f.underlying, f.elements.map((e) => e.key)]), []);
});

test('the browser does report rects for it, and open <details> text is still measured', async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 360, height: 800}});
  await page.goto(server.url + 'fixtures/details/index.html');
  await page.addScriptTag({content: await readFile('dist/core.iife.js', 'utf8')});
  const out = await page.evaluate(() => {
    const p = document.querySelector('#passage');
    const keys = __ResponsiveLint.webSnapshot({revealSkipped: true}).texts.map((t) => t.key);
    return {rects: p.getClientRects().length, height: p.getBoundingClientRect().height, keys};
  });
  await browser.close();
  assert.ok(out.height > 0 || out.rects > 0, 'the trap: Chrome gives the hidden passage a box');
  assert.ok(!out.keys.some((k) => k.includes('#passage') || k.includes('#closed>p')), 'closed passage skipped');
  assert.ok(out.keys.some((k) => k.includes('open-passage')), 'open passage measured');
});
