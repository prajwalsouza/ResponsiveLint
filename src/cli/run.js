// Drives a real browser: discovers states, sweeps widths in each state, and analyses the snapshots.
import {readFile, stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {chromium} from 'playwright';
import {analyze} from '../core/analyze.js';
import {serveFolder} from './server.js';

const here = dirname(fileURLToPath(import.meta.url));
const MODES = {
  quick: {from: 360, to: 1440, step: 360, states: 0},
  normal: {from: 320, to: 1920, step: 48, states: 8},
  aggressive: {from: 320, to: 1920, step: 24, states: 20},
};

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/;

// Runs before any page script: records WebGL/WebGPU contexts and WebXR sessions for 3D detection.
const INIT = `(() => {
  const c = window.__rlContexts = {};
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const ctx = orig.call(this, type, ...rest); if (ctx && /webgl|webgpu/.test(type)) c[type.replace('experimental-', '')] = (c[type] || 0) + 1; return ctx; };
  if (navigator.xr && navigator.xr.requestSession) { const r = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = (...a) => { window.__rlXR = true; return r(...a); }; }
  window.alert = window.confirm = window.prompt = () => undefined;
})();`;

export async function check(target, options = {}) {
  const mode = MODES[options.mode || 'normal'];
  const from = options.from ?? mode.from, to = options.to ?? mode.to, step = options.step ?? mode.step;
  const maxStates = options.states ?? mode.states;
  const widths = options.widths || range(from, to, step);
  const log = options.log || (() => {});
  const height = options.height || 900;

  let server = null, url = target;
  if (!/^https?:\/\//.test(target)) {
    if (!(await stat(target).catch(() => null))) throw new Error(`No such URL or folder: ${target}`);
    server = await serveFolder(target); url = server.url;
  }
  if (options.route) url = new URL(options.route, url).href;
  const origin = new URL(url).origin;
  if (!LOCAL.test(new URL(url).hostname) && !options.allowRemote) {
    throw new Error(`ResponsiveLint clicks through pages to find states, so it only runs against local or test hosts. Pass --allow-remote to check ${new URL(url).hostname} anyway.`);
  }

  const bundle = await readFile(join(here, '../../dist/core.iife.js'), 'utf8').catch(() => { throw new Error('dist/core.iife.js is missing. Run npm run build first.'); });
  const browser = await chromium.launch({headless: true});
  const context = await browser.newContext({viewport: {width: 1280, height}, deviceScaleFactor: 1, acceptDownloads: false});
  await context.addInitScript(INIT);
  await context.addInitScript(bundle);
  if (options.storage) await context.addInitScript(([s]) => { for (const [k, v] of Object.entries(s)) try { localStorage.setItem(k, v); } catch {} }, [options.storage]);
  // Safety: no writes, no other sites' pages.
  await context.route('**/*', (route) => {
    const req = route.request();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) return route.abort();
    if (req.isNavigationRequest() && new URL(req.url()).origin !== origin) return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));

  const settle = async (extra = 0) => {
    await page.evaluate(async (extra) => {
      await document.fonts?.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const anims = (document.getAnimations?.() || []).filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity);
      await Promise.race([Promise.all(anims.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 600))]);
      if (extra) await new Promise((r) => setTimeout(r, extra));
    }, extra).catch(() => {});
  };
  const open = async (state, width) => {
    await page.setViewportSize({width: width || 1280, height});
    await page.goto(url, {waitUntil: 'load'});
    await settle(options.wait || 300);
    for (const a of state.actions) {
      await page.click(a.click, {timeout: 3000});
      await settle(150);
    }
  };

  const started = Date.now();
  const states = [{id: 'default', label: 'Default', actions: []}];
  let env = null;
  try {
    await open(states[0]);
    env = await page.evaluate(() => __ResponsiveLint.detectEnvironment());
    // ---- state discovery ----
    if (maxStates > 0) {
      const base = await page.evaluate(() => __ResponsiveLint.layoutSignature());
      const candidates = await page.evaluate((limit) => __ResponsiveLint.discoverCandidates({limit}), options.candidates || 40);
      log(`Exploring ${candidates.length} kinds of control for states…`);
      const found = [];
      const seen = new Set([stateFingerprint(base)]);
      for (const c of candidates) {
        const state = {id: 's' + (found.length + 1), label: describe(c), actions: [{click: c.key}]};
        try { await open(state); } catch { continue; }
        if (new URL(page.url()).origin !== origin) continue;
        const sig = await page.evaluate(() => __ResponsiveLint.layoutSignature());
        const change = layoutChange(base, sig);
        if (change < 0.02) continue; // a click that moves nothing (or only changes the URL hash) is not a new state
        const fp = stateFingerprint(sig);
        if (seen.has(fp)) continue;
        seen.add(fp);
        found.push({...state, change: +change.toFixed(3), hash: sig.hash});
      }
      found.sort((a, b) => b.change - a.change);
      states.push(...found.slice(0, maxStates).map((s, i) => ({...s, id: 's' + (i + 1)})));
      log(`Found ${found.length} states; checking ${states.length - 1} plus the default.`);
    }
    // ---- width sweep in each state ----
    const snapshots = [];
    for (const state of states) {
      try { await open(state, 1280); } catch (e) { log(`Could not reach state "${state.label}": ${e.message}`); continue; }
      for (const w of widths) {
        await page.setViewportSize({width: w, height});
        await page.evaluate(() => scrollTo(0, 0));
        await settle();
        const snap = await page.evaluate(() => __ResponsiveLint.checkNow({revealSkipped: true}));
        snapshots.push({state: {id: state.id, label: state.label}, width: w, findings: snap.findings, measures: snap.measures});
      }
      log(`  ${state.label}: ${widths.length} widths`);
    }
    const result = analyze(snapshots, {only: options.only, skip: options.skip, minConfidence: options.minConfidence});
    // ---- evidence screenshots ----
    if (options.evidence) {
      for (const f of result.findings.slice(0, options.evidence)) {
        const inst = f.instances.find((i) => i.rect) || f.instances[0];
        const state = states.find((s) => s.id === inst.state);
        if (!state || !inst.rect) continue;
        f.evidence = [];
        const goodWidth = f.goodWidth || widths.find((w) => !f.widths.includes(w));
        for (const [w, kind] of [[inst.width, 'bad'], [goodWidth, 'good']]) {
          if (!w) continue;
          try {
            await open(state, w);
            const r = kind === 'bad' ? inst.rect : await page.evaluate((key) => { const el = document.querySelector(key); if (!el) return null; const b = el.getBoundingClientRect(); return {left: b.left + scrollX, top: b.top + scrollY, right: b.right + scrollX, bottom: b.bottom + scrollY}; }, f.elements[0].key).catch(() => null);
            if (!r) continue;
            await page.evaluate(([key]) => { const el = document.querySelector(key); if (el) el.style.outline = '2px solid #e5484d'; }, [f.elements[0].key]).catch(() => {});
            const pad = 40;
            const clip = {x: Math.max(0, r.left - pad), y: Math.max(0, r.top - pad), width: Math.min(w, r.right - r.left + 2 * pad), height: Math.min(700, r.bottom - r.top + 2 * pad)};
            if (clip.width < 4 || clip.height < 4) continue;
            const png = await page.screenshot({clip, fullPage: true});
            f.evidence.push({kind, width: w, png: png.toString('base64')});
          } catch {}
        }
      }
    }
    return {target, url, startedAt: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 1000), mode: options.mode || 'normal',
      widths, states: states.map(({id, label, change}) => ({id, label, change})), env, pageErrors: [...new Set(errors)].slice(0, 10), ...result};
  } finally {
    await browser.close();
    if (server) await server.close();
  }
}

export function range(from, to, step) { const out = []; for (let w = from; w <= to; w += step) out.push(w); if (out[out.length - 1] !== to) out.push(to); return out; }

function describe(c) {
  const role = c.role === 'a' ? 'link' : c.role;
  return `after clicking ${role} "${c.label}"`;
}

/** The share of the default layout's boxes that moved, resized, appeared or disappeared. */
function layoutChange(a, b) {
  const A = new Map(a.boxes.map((x) => [x[0], x])), B = new Map(b.boxes.map((x) => [x[0], x]));
  let changed = 0;
  for (const [k, x] of A) { const y = B.get(k); if (!y || Math.abs(x[1] - y[1]) > 4 || Math.abs(x[2] - y[2]) > 4 || Math.abs(x[3] - y[3]) > 4 || Math.abs(x[4] - y[4]) > 4) changed++; }
  for (const k of B.keys()) if (!A.has(k)) changed++;
  return changed / Math.max(1, A.size + B.size) * 2;
}

function stateFingerprint(sig) {
  const big = sig.boxes.filter((x) => x[3] * x[4] > 20000).map((x) => [x[0], x[1] >> 4, x[2] >> 4, x[3] >> 4, x[4] >> 4].join(',')).sort().join(';');
  return sig.hash + '|' + big;
}
