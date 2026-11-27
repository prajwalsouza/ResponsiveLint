// The script-tag version: console findings, the overlay, and the width sweep in a hidden copy of the page.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serveFolder} from '../src/cli/server.js';

test('script tag logs findings, draws the overlay and sweeps widths', {timeout: 120000}, async () => {
  const server = await serveFolder('.');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport: {width: 944, height: 900}});
    const logs = [];
    page.on('console', (m) => logs.push(m.text()));
    await page.goto(server.url + 'fixtures/planted/live.html');
    await page.waitForFunction(() => window.ResponsiveLint && window.ResponsiveLint.findings.some((f) => f.rule === 'width-outlier'), null, {timeout: 60000});
    const rules = await page.evaluate(() => [...new Set(ResponsiveLint.findings.map((f) => f.rule))]);
    for (const r of ['squashed-text', 'hidden-control', 'clipped-text', 'width-outlier']) assert.ok(rules.includes(r), 'missing ' + r + ' in ' + rules);
    assert.ok(logs.some((l) => l.includes('ResponsiveLint') && l.includes('hidden-control')), 'console group for hidden-control');
    assert.ok(await page.locator('[data-rl-overlay]').count() > 0, 'overlay drawn');
    assert.ok(await page.locator('iframe[name=responsivelint-frame]').count() === 0, 'sweep frame removed after the sweep');
  } finally { await browser.close(); await server.close(); }
});
