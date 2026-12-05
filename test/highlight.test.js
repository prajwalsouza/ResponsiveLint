// The highlighter's label stays inside the window and avoids page text; findings quote what was measured.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {check} from '../src/cli/run.js';
import {serveFolder} from '../src/cli/server.js';

let server, browser;
before(async () => { server = await serveFolder('.'); browser = await chromium.launch(); });
after(async () => { await browser.close(); server.close(); });

test('broken-word quotes the real split, not a stock example', async () => {
  const r = await check(server.url + 'fixtures/highlight/index.html', {from: 320, to: 640, step: 320, states: 0, stress: false});
  const f = r.findings.find((x) => x.rule === 'broken-word' && x.elements[0].key === '#tab');
  assert.ok(f, JSON.stringify(r.findings.map((x) => [x.rule, x.elements[0].key])));
  assert.match(f.why, /"Today" is broken in the middle \("[A-Za-z]+" \/ "[A-Za-z]+"/);
  assert.equal(f.measured.split.parts.join(''), 'Today');
  assert.doesNotMatch(f.why, /Searc/);
});

async function labelAt(width, key, title) {
  const page = await browser.newPage({viewport: {width, height: 600}});
  await page.goto(server.url + 'fixtures/highlight/index.html');
  await page.addScriptTag({content: await readFile('dist/core.iife.js', 'utf8')});
  const out = await page.evaluate(([key, title]) => {
    __ResponsiveLint.highlight(document, {title, severity: 'warning', elements: [{key}]}, {width: innerWidth});
    const host = document.querySelector('[data-rl-overlay="highlight"]');
    const label = host.shadowRoot.querySelector('[part="label"]');
    const b = label.getBoundingClientRect();
    // Page text under the label: sample it, as the highlighter does.
    let covered = 0;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) {
      const x = b.left + (i + 0.5) * b.width / 8, y = b.top + (j + 0.5) * b.height / 2;
      const el = document.elementFromPoint(x, y);
      if (el && el !== host && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() && [...(() => { const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects(); })()].some((q) => x >= q.left && x <= q.right && y >= q.top && y <= q.bottom))) covered++;
    }
    return {left: b.left, right: b.right, width: b.width, height: b.height, text: label.textContent, vw: innerWidth, covered};
  }, [key, title]);
  await page.close();
  return out;
}

test('the label stays inside the window, wrapping when it must, and adds no words', async () => {
  const title = 'Breaks with wider text spacing: text squeezed to about one word per line';
  const l = await labelAt(320, '#edge', title);
  assert.ok(l.left >= 0 && l.right <= l.vw, JSON.stringify(l));
  assert.ok(l.width > 100, 'one line of words, not one letter per line');
  assert.equal(l.text, `${title} · 320 px`);
});

test('the label sits where it covers the least page text', async () => {
  const l = await labelAt(640, '#tab', 'A word is split across lines');
  assert.equal(l.covered, 0, JSON.stringify(l));
});
