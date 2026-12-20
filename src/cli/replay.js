// Guided replay from the command line: a visible browser goes through a report's findings one at a time. Each
// step starts from zero: a fresh load at the start width with the report's storage, the clicks that led to the
// state, then the finding's width. The bar's Previous and Next call back here through page.exposeFunction.
import {stat} from 'node:fs/promises';
import {openBrowser, LOCAL, START_WIDTH} from './run.js';
import {serveFolder} from './server.js';

/**
 * replay(report, {headless, allowRemote, base, wait, clickWait, clickTimeout, pace, onStep}) opens the first
 * finding and returns {page, findings, go(i), current(), close(), done}. done resolves when the bar or the
 * browser is closed.
 */
export async function replay(report, options = {}) {
  const findings = (report.findings || []).filter((f) => f.replay);
  if (!report.findings?.length) throw new Error('The report has no findings to replay.');
  if (!findings.length) throw new Error('The findings in this report have no replay recipe. Run the check again with ResponsiveLint 0.2.0 or newer.');

  // A folder report was served on a port that is gone: serve the folder again. --base moves every finding to
  // another origin, for a dev server that now runs on a different port.
  let server = null, base = options.base || null;
  if (!base && report.target && !/^https?:\/\//.test(report.target)) {
    if (!(await stat(report.target).catch(() => null))) throw new Error(`The report's folder ${report.target} is missing. Pass a base URL to replay it against a running server.`);
    server = await serveFolder(report.target); base = server.url;
  }
  const move = (u) => { if (!base) return u; const from = new URL(u), to = new URL(base); return to.origin + from.pathname + from.search + from.hash; };
  for (const f of findings) f.replay = {...f.replay, url: move(f.replay.url)};
  const origin = new URL(findings[0].replay.url).origin;
  for (const f of findings) {
    const host = new URL(f.replay.url).hostname;
    if (!LOCAL.test(host) && !options.allowRemote) throw new Error(`ResponsiveLint replays clicks, so it only runs against local or test hosts. Pass --allow-remote to replay on ${host} anyway.`);
    if (new URL(f.replay.url).origin !== origin) throw new Error('Every finding in a replay must come from the same site.');
  }

  const timing = {...report.timing};
  for (const k of ['wait', 'clickWait', 'clickTimeout', 'pace']) if (options[k] != null) timing[k] = options[k];
  const r0 = findings[0].replay;
  const {browser, page, open, resize} = await openBrowser({url: r0.url, origin, height: r0.height || 900, storage: r0.storage, timing, headless: options.headless ?? false});

  let index = -1, busy = false, closed = false, finish;
  const done = new Promise((r) => { finish = r; });
  const close = async () => {
    if (closed) return; closed = true;
    await browser.close().catch(() => {});
    if (server) await server.close();
    finish();
  };
  browser.on('disconnected', () => { if (!closed) close(); });
  page.on('close', () => { if (!closed) close(); });

  // Browser text size for larger-text findings (the same setting the check used).
  let cdp = null;
  const textSize = async (pct) => {
    cdp = cdp || (await page.context().newCDPSession(page).catch(() => null));
    await cdp?.send('Page.setFontSizes', {fontSizes: {standard: Math.round(16 * pct / 100), fixed: Math.round(13 * pct / 100)}}).catch(() => {});
  };

  const go = async (i) => {
    if (busy || closed || i < 0 || i >= findings.length) return null;
    busy = true; index = i;
    const f = findings[i], r = f.replay;
    let note = '';
    try {
      const v = r.variant;
      await textSize(v?.textSize || 100);
      const apply = () => (v?.apply || v?.parts ? page.evaluate((v) => window.__ResponsiveLint.applyVariant(v), v).catch(() => {}) : null);
      await page.setExtraHTTPHeaders(v?.headers || {});
      const target = v?.href ? new URL(new URL(v.href).pathname + new URL(v.href).search, r.url).href : r.url;
      await open({actions: r.actions}, r.startWidth || START_WIDTH, target);
      await apply();
      if (await resize({actions: r.actions}, r.width, target)) { await apply(); note = `The page reloaded itself at ${r.width} px, so it was opened again at that width.`; }
      if (v) note = (note ? note + ' ' : '') + `Shown with ${v.label}.`;
    } catch (e) {
      note = `Could not repeat the steps: ${String(e.message).split('\n')[0]}`;
    }
    if (!r.actions.length && r.state === 'live') note = note || 'Shown in the starting state: clicks made on the live page are not recorded.';
    let result = {found: false, rect: null};
    if (!closed) {
      result = await page.evaluate(([f, i, n, note]) => {
        const R = window.__ResponsiveLint, w = f.replay.width;
        const inst = (f.instances || []).find((x) => x.width === w && x.state === f.replay.state && x.rect);
        const h = R.highlight(document, f, {width: w, rect: inst?.rect});
        window.__rlBar?.remove();
        const args = {finding: f, index: i, total: n, width: w, note: note || (h.found ? '' : 'The element is not on the page at this width.')};
        const step = (j) => { bar.update({...args, busy: true}); window.__rlGo(j); };
        const bar = window.__rlBar = R.createBar(document, {onPrev: () => step(i - 1), onNext: () => step(i + 1), onClose: () => window.__rlClose()});
        bar.update(args);
        return {found: h.found, rect: h.rect};
      }, [f, i, findings.length, note]).catch(() => ({found: false, rect: null}));
    }
    busy = false;
    const out = {index: i, finding: f, note, ...result};
    options.onStep?.(out);
    return out;
  };
  // Called from the bar. Not awaited inside the binding, because the step navigates the page that called it.
  await page.exposeFunction('__rlGo', (i) => { setTimeout(() => go(i)); });
  await page.exposeFunction('__rlClose', () => { setTimeout(close); });
  await go(options.start || 0);
  return {page, findings, go, current: () => index, close, done};
}
