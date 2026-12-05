// Guided replay and timing: the report keeps each finding's recipe, following the recipe reproduces the finding,
// both replays start every step from a fresh load at the right width, and the timing options reach slow states.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {check} from '../src/cli/run.js';
import {replay} from '../src/cli/replay.js';
import {serveFolder} from '../src/cli/server.js';

const SHOTS = '.responsivelint/screens/';
const WIDTHS = [360, 480, 600, 720, 840, 960, 1080, 1200];
let server, report, overlap;
const isDetails = (f) => f.rule === 'text-overlap' && f.states.every((s) => s.includes('Show details'));

before(async () => {
  await mkdir(SHOTS, {recursive: true});
  server = await serveFolder('.');
  report = await check(server.url + 'fixtures/planted/index.html', {widths: WIDTHS, states: 4});
  overlap = report.findings.find(isDetails);
});
after(() => server.close());

test('the report keeps the click path and a replay recipe on every finding', () => {
  const st = report.states.find((s) => /Show details/.test(s.label));
  assert.deepEqual(st.actions, [{click: '#toggle'}]);
  assert.ok(overlap, 'overlap after opening details is found');
  for (const f of report.findings) {
    const r = f.replay;
    assert.ok(r && r.url && Array.isArray(r.actions) && r.width && r.startWidth, 'recipe on ' + f.rule);
    assert.ok(f.bands.some(([a, b]) => r.width >= a && r.width <= b), `${f.rule}: ${r.width} px lies in ${JSON.stringify(f.bands)}`);
  }
  assert.equal(overlap.replay.state, st.id);
  assert.deepEqual(overlap.replay.actions, [{click: '#toggle'}]);
  assert.deepEqual(report.timing, {wait: 300, clickWait: 300, clickTimeout: 3000, pace: 0});
});

test('following the recipe from zero reproduces the finding', {timeout: 60000}, async () => {
  const browser = await chromium.launch();
  try {
    const r = overlap.replay;
    const page = await browser.newPage({viewport: {width: r.startWidth, height: r.height}});
    await page.addInitScript(await readFile('dist/core.iife.js', 'utf8'));
    await page.goto(r.url);
    for (const a of r.actions) await page.click(a.click);
    await page.setViewportSize({width: r.width, height: r.height});
    await page.waitForTimeout(200);
    const keys = await page.evaluate(() => __ResponsiveLint.checkNow().findings.filter((f) => f.rule === 'text-overlap').map((f) => f.keys));
    const want = overlap.elements.map((e) => e.key);
    assert.ok(keys.some((k) => want.every((w) => k.some((x) => x === w || x.startsWith(w + '>') || w.startsWith(x + '>')))),
      `overlap of ${want} reproduced, got ${JSON.stringify(keys)}`);
  } finally { await browser.close(); }
});

test('command-line replay: each step loads from zero, repeats the clicks, sets the width and points at the element', {timeout: 90000}, async () => {
  const steps = [];
  const s = await replay(report, {headless: true, onStep: (x) => steps.push(x)});
  try {
    const i = s.findings.findIndex(isDetails);
    const first = await s.page.evaluate(() => performance.timeOrigin);
    await s.go(i);
    const f = s.findings[i];
    assert.equal(s.page.viewportSize().width, f.replay.width);
    assert.equal(await s.page.getAttribute('#toggle', 'aria-expanded'), 'true', 'the click was repeated');
    assert.ok(await s.page.evaluate(() => performance.timeOrigin) !== first, 'fresh load');
    const key = f.elements[0].key;
    assert.ok(await s.page.evaluate((k) => {
      const h = document.querySelector('[data-rl-overlay=highlight]'), el = document.querySelector(k);
      const o = h.shadowRoot.querySelector('[part=outline]').getBoundingClientRect(), b = el.getBoundingClientRect();
      return Math.abs(o.left + 3 - b.left) < 4 && Math.abs(o.top + 3 - b.top) < 4;
    }, key), 'highlight sits on the element');
    // The highlighter adds only the finding's own label.
    const words = await s.page.evaluate(() => document.querySelector('[data-rl-overlay=highlight]').shadowRoot.textContent);
    assert.equal(words, `${f.title} · ${f.replay.width} px`);
    await s.page.screenshot({path: SHOTS + 'cli-replay-' + f.replay.width + '.png'});
    // Next, from the bar, calls back to Node through page.exposeFunction.
    const n = steps.length;
    const j = i > 0 ? i - 1 : i + 1;
    await s.page.locator(`[data-rl-overlay=bar] button.${j < i ? 'prev' : 'next'}`).click();
    await waitUntil(() => steps.length > n);
    assert.equal(steps.at(-1).index, j);
    assert.equal(s.page.viewportSize().width, s.findings[j].replay.width);
  } finally { await s.close(); }
});

test('in-page replay: Next reloads the frame at the finding width and the highlight sits on the element', {timeout: 120000}, async () => {
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const page = await browser.newPage({viewport: {width: w, height: h}});
      await page.goto(server.url + 'fixtures/planted/live.html');
      await page.waitForFunction(() => window.ResponsiveLint && ResponsiveLint.findings.some((f) => f.rule === 'width-outlier'), null, {timeout: 60000});
      // Live findings: no click path, shown in the starting state.
      await page.evaluate(() => { window.__rl = ResponsiveLint.replay(); });
      await page.waitForFunction(() => document.querySelector('[data-rl-overlay=replay]')?.dataset.step === '0', null, {timeout: 30000});
      const loads = await page.evaluate(() => window.__rlFrameLoads);
      await page.locator('[data-rl-overlay=bar] button.next').click();
      await page.waitForFunction(() => document.querySelector('[data-rl-overlay=replay]')?.dataset.step === '1', null, {timeout: 30000});
      const st = await page.evaluate(async () => {
        const s = await window.__rl, frame = s.frame, r = s.steps[1];
        const doc = frame.contentDocument;
        const host = doc.querySelector('[data-rl-overlay=highlight]');
        return {loads: window.__rlFrameLoads, frameWidth: frame.contentWindow.innerWidth, want: r.width, host: !!host,
          bar: document.querySelector('[data-rl-overlay=bar]').shadowRoot.querySelector('.bar').getBoundingClientRect().right, note: document.querySelector('[data-rl-overlay=bar]').shadowRoot.querySelector('.note').textContent};
      });
      assert.equal(st.loads, loads + 1, 'Next made a fresh load');
      assert.equal(st.frameWidth, st.want, 'frame at the finding width');
      assert.ok(st.host, 'highlight drawn inside the frame');
      assert.ok(st.bar <= w, `bar fits at ${w} px`);
      assert.match(st.note, /starting state/);
      // Report findings with a click path, replayed in the page.
      await page.evaluate((list) => { window.__rl.then((s) => s.close()); window.__rl2 = ResponsiveLint.replay(list); }, report.findings);
      const i = report.findings.findIndex(isDetails);
      await page.evaluate((i) => window.__rl2.then((s) => s.go(i)), i);
      const on = await page.evaluate(async ([key]) => {
        const s = await window.__rl2, doc = s.frame.contentDocument;
        const host = doc.querySelector('[data-rl-overlay=highlight]'), el = doc.querySelector(key);
        const o = host.shadowRoot.querySelector('[part=outline]').getBoundingClientRect(), b = el.getBoundingClientRect();
        return {expanded: doc.querySelector('#toggle').getAttribute('aria-expanded'), width: s.frame.contentWindow.innerWidth,
          on: Math.abs(o.left + 3 - b.left) < 4 && Math.abs(o.top + 3 - b.top) < 4};
      }, [overlap.elements[0].key]);
      assert.equal(on.expanded, 'true', 'clicks repeated in the frame');
      assert.equal(on.width, overlap.replay.width);
      assert.ok(on.on, 'highlight sits on the element');
      await page.screenshot({path: `${SHOTS}in-page-replay-${w}.png`});
      await page.evaluate(() => window.__rl2.then((s) => s.close()));
      assert.equal(await page.locator('[data-rl-overlay=replay],[data-rl-overlay=bar]').count(), 0, 'closed');
      await page.close();
    }
  } finally { await browser.close(); }
});

test('timing: --click-wait reaches a slow panel, the network wait reaches a slow request, --pace spaces loads', {timeout: 180000}, async () => {
  const loads = [];
  const slow = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/slow-data') { await new Promise((r) => setTimeout(r, +u.searchParams.get('ms') || 1000)); res.writeHead(200, {'content-type': 'application/json'}).end('{}'); return; }
    if (u.pathname === '/') { loads.push(Date.now()); res.writeHead(200, {'content-type': 'text/html'}).end(await readFile('fixtures/slow/index.html')); return; }
    res.writeHead(404).end();
  });
  await new Promise((r) => slow.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${slow.address().port}/`;
  const gaps = () => loads.slice(1).map((t, i) => t - loads[i]);
  try {
    const plain = await check(url, {widths: [400, 1000], states: 4, stress: false});
    const plainGaps = gaps();
    assert.ok(plain.states.some((s) => /Load notes/.test(s.label)), 'the network wait reaches the slow request: ' + plain.states.map((s) => s.label));
    assert.ok(!plain.states.some((s) => /Show later/.test(s.label)), 'without --click-wait the delayed panel is missed');
    loads.length = 0;
    const paced = await check(url, {widths: [400, 1000], states: 4, clickWait: 2000, pace: 1200, stress: false});
    assert.ok(paced.states.some((s) => /Show later/.test(s.label)), 'with --click-wait the delayed panel is found');
    assert.equal(paced.timing.pace, 1200);
    assert.ok(Math.min(...gaps()) >= 1150, `pace spaces page loads: ${gaps()}`);
    assert.ok(Math.min(...plainGaps) < 1150, `without pace loads come faster: ${plainGaps}`);
  } finally { await new Promise((r) => slow.close(r)); }
});

test('a page that reloads itself at a breakpoint is checked and replayed', {timeout: 120000}, async () => {
  const logs = [];
  const r = await check(server.url + 'fixtures/reload/index.html', {widths: [360, 480, 720, 960], states: 0, log: (l) => logs.push(l)});
  assert.ok(logs.some((l) => /reloaded itself at 360, 720 px/.test(l)), logs.join('\n'));
  const f = r.findings.find((x) => x.rule === 'text-overlap');
  assert.ok(f && f.widths.every((w) => w < 600), 'overlap below 600 px: ' + JSON.stringify(r.findings.map((x) => [x.rule, x.widths])));
  const steps = [];
  const s = await replay({...r, findings: [f]}, {headless: true, onStep: (x) => steps.push(x)});
  try {
    assert.ok(steps[0].found, 'element found after the reload');
    assert.match(steps[0].note, /reloaded itself/);
    assert.equal(await s.page.evaluate(() => innerWidth), f.replay.width);
  } finally { await s.close(); }
});

async function waitUntil(fn, timeout = 20000) {
  const end = Date.now() + timeout;
  while (!fn()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 50)); }
}
