// Drives a real browser: discovers states, sweeps widths in each state, and analyses the snapshots.
import {readFile, stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {chromium} from 'playwright';
import {analyze} from '../core/analyze.js';
import {serveFolder} from './server.js';
import {recipe, START_WIDTH} from '../core/recipe.js';
import {webVariants, stressFindings, stressAxes, comboVariant} from '../core/variants.js';
import {allPoints, pairwise, smartSample, issueKey} from '../core/combine.js';

export {START_WIDTH};

const here = dirname(fileURLToPath(import.meta.url));
const MODES = {
  quick: {from: 360, to: 1440, step: 360, states: 0},
  normal: {from: 320, to: 1920, step: 48, states: 8},
  aggressive: {from: 320, to: 1920, step: 24, states: 20},
};

export const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/;
/** Timing defaults, in milliseconds. The same names work on the command line and in the script tag. */
export const TIMING = {wait: 300, clickWait: 300, clickTimeout: 3000, pace: 0};
const NETWORK_CAP = 5000, NETWORK_IDLE = 250;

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

  const {browser, page, open, resize, settle, errors, timing} = await openBrowser({url, origin, height, storage: options.storage, timing: options});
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
      try { await open(state, START_WIDTH); } catch (e) { log(`Could not reach state "${state.label}": ${e.message}`); continue; }
      const reloads = [];
      for (const w of widths) {
        try { if (await resize(state, w)) reloads.push(w); } catch (e) { log(`  ${state.label}: skipped ${w} px (${e.message.split('\n')[0]})`); continue; }
        await page.evaluate(() => scrollTo(0, 0)).catch(() => {});
        const snap = await page.evaluate(() => __ResponsiveLint.checkNow({revealSkipped: true}));
        snapshots.push({state: {id: state.id, label: state.label}, width: w, findings: snap.findings, measures: snap.measures, pressure: snap.pressure});
      }
      log(`  ${state.label}: ${widths.length} widths${reloads.length ? ` (the page reloaded itself at ${reloads.join(', ')} px; each time it was opened again at that width; if findings appear just after those widths, raise --wait)` : ''}`);
    }
    const result = analyze(snapshots, {only: options.only, skip: options.skip, minConfidence: options.minConfidence});
    // ---- stress: larger text, text spacing, longer text ----
    const stress = options.stress ?? (options.mode !== 'quick');
    if (stress) {
      const variants = [...(await localeVariants(page, open, states[0], origin, options)), ...webVariants(options)];
      const vWidths = spread(widths, options.stressWidths || 10);
      const vStates = states.slice(0, 1 + (options.stressStates ?? 3));
      const runs = [];
      const cdp = await page.context().newCDPSession(page);
      const fontSize = (pct) => cdp.send('Page.setFontSizes', {fontSizes: {standard: Math.round(16 * pct / 100), fixed: Math.round(13 * pct / 100)}}).catch(() => {});
      const combine = options.combine || 'one';
      // One page open per variant and state; every width in `ws` is measured in it.
      const renderGroup = async (v, state, ws) => {
        const snaps = [];
        if (v.textSize) await fontSize(v.textSize);
        if (v.headers) await page.setExtraHTTPHeaders(v.headers);
        const target = v.href || url;
        try {
          const apply = () => page.evaluate((v) => __ResponsiveLint.applyVariant(v), v).catch(() => {});
          try { await open(state, START_WIDTH, target); } catch { return snaps; }
          await apply();
          await settle();
          const growth = await page.evaluate(() => __ResponsiveLint.growthMap()).catch(() => []);
          for (const w of ws) {
            try { if (await resize(state, w, target)) { await apply(); await settle(); } } catch { continue; }
            await page.evaluate(() => scrollTo(0, 0)).catch(() => {});
            const snap = await page.evaluate(() => __ResponsiveLint.checkNow({revealSkipped: true}));
            snaps.push({state: {id: state.id, label: state.label}, width: w, findings: snap.findings, measures: [], growth, pressure: snap.pressure});
          }
        } finally { if (v.textSize) await fontSize(100); if (v.headers) await page.setExtraHTTPHeaders({}); }
        return snaps;
      };
      let renders = 0;
      const used = [...variants];
      if (combine === 'one') {
        log(`Stress: ${variants.map((v) => v.label).join(', ')} at ${vWidths.length} widths in ${vStates.length} state${vStates.length === 1 ? '' : 's'}…`);
        for (const v of variants) {
          const snaps = [];
          for (const state of vStates) snaps.push(...await renderGroup(v, state, vWidths));
          renders += snaps.length;
          runs.push({variant: v, snapshots: snaps});
        }
      } else {
        // Combinations: width × state × one level of each change (text size, spacing, longer text, items).
        const axes = [{name: 'width', kind: 'width', levels: [...vWidths].sort((a, b) => b - a).map((w) => ({id: w}))},
          {name: 'state', kind: 'category', levels: vStates.map((st) => ({id: st.id}))}, ...stressAxes(variants)];
        const candidates = allPoints(axes);
        const isBase = (p) => axes.every((a, i) => a.kind !== 'stress' || p[i] === 0);
        const issuesOf = (snap) => [...new Set(snap.findings.map((f) => issueKey(snap.state.id, f)))];
        const known = snapshots.filter((sn) => vWidths.includes(sn.width) && vStates.some((st) => st.id === sn.state.id))
          .map((sn) => ({point: [axes[0].levels.findIndex((l) => l.id === sn.width), vStates.findIndex((st) => st.id === sn.state.id), ...axes.slice(2).map(() => 0)], issues: issuesOf(sn), pressure: sn.pressure}));
        const byVariant = new Map();
        const poolOut = [...known];
        const evaluate = async (points) => {
          const groups = new Map();
          points.forEach((p, i) => { const v = comboVariant(axes, p); const k = v.id + '@' + p[1]; if (!groups.has(k)) groups.set(k, {v, state: vStates[p[1]], items: []}); groups.get(k).items.push({p, i}); });
          const out = new Array(points.length).fill(null).map(() => []);
          for (const {v, state, items} of groups.values()) {
            const snaps = await renderGroup(v, state, items.map(({p}) => axes[0].levels[p[0]].id));
            renders += snaps.length;
            if (!byVariant.has(v.id)) { byVariant.set(v.id, {variant: v, snapshots: []}); if (!used.includes(v)) used.push(v); }
            byVariant.get(v.id).snapshots.push(...snaps);
            for (const {p, i} of items) { const sn = snaps.find((x) => x.width === axes[0].levels[p[0]].id); out[i] = {issues: sn ? issuesOf(sn) : [], pressure: sn?.pressure}; poolOut.push({point: p, ...out[i]}); }
          }
          return out;
        };
        const oneCount = variants.length * vWidths.length * vStates.length;
        if (combine === 'all') {
          const pts = candidates.filter((p) => !isBase(p));
          log(`Stress, every combination: ${pts.length} renders (${axes.slice(2).map((a) => a.levels.length).join(' × ')} changes × ${vWidths.length} widths × ${vStates.length} states)…`);
          for (let i = 0; i < pts.length; i += 200) { await evaluate(pts.slice(i, i + 200)); log(`  ${Math.min(i + 200, pts.length)} / ${pts.length}`); }
        } else if (combine === 'pairs') {
          const pts = pairwise(axes, candidates, {include: known.map((k) => k.point)}).filter((p) => !isBase(p));
          log(`Stress, every pair of changes: ${pts.length} renders…`);
          await evaluate(pts);
        } else if (combine === 'smart') {
          const budget = options.budget || oneCount;
          log(`Stress, smart sampling: up to ${budget} renders of ${candidates.length - known.length} combinations…`);
          const res = await smartSample({axes, candidates, evaluate, budget, known, stateAxis: 1, seed: options.seed || 1});
          log(`  ${res.spent} renders, ${res.issues} problems seen${res.stopped === 'converged' ? ' (nothing left worth rendering)' : ''}.`);
        } else throw new Error(`Unknown --combine mode "${combine}": use one, pairs, all or smart.`);
        runs.push(...byVariant.values());
        if (options.pool) {
          const {writeFile} = await import('node:fs/promises');
          await writeFile(options.pool, JSON.stringify({axes: axes.map((a) => ({...a, levels: a.levels.map(({variant, ...l}) => l)})), stateAxis: 1, pool: poolOut}));
          log(`Wrote the rendered combinations to ${options.pool}.`);
        }
      }
      const found = stressFindings(snapshots.filter((s) => vStates.some((st) => st.id === s.state.id)), runs, {only: options.only, skip: options.skip});
      result.findings.push(...found);
      result.stress = {combine, renders, variantsFull: used, variants: variants.map(({id, family, label, amount, grade}) => ({id, family, label, amount, grade})), widths: vWidths, states: vStates.map((s) => s.id)};
      log(`Stress: ${found.length} finding${found.length === 1 ? '' : 's'} that the page's own text does not cause.`);
    }
    const variantOf = new Map((result.stress?.variantsFull || []).map((v) => [v.id, v]));
    for (const f of result.findings) {
      f.replay = recipe(f, states, {url, route: options.route || null, storage: options.storage || {}, height});
      // A stress finding is repeated with its variant: the text size, spacing or longer text it took.
      if (f.variant && variantOf.has(f.variant.id)) f.replay.variant = variantOf.get(f.variant.id);
    }
    if (result.stress) delete result.stress.variantsFull;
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
    return {target, url, startedAt: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 1000), mode: options.mode || 'normal', timing,
      widths, states: states.map(({id, label, change, actions}) => ({id, label, change, actions})), env, pageErrors: [...new Set(errors)].slice(0, 10), ...result};
  } finally {
    await browser.close();
    if (server) await server.close();
  }
}

/**
 * Launches Chromium with the safety rules and returns open(state, width): a fresh load, then the clicks, each
 * paced and followed by network quiet, the settle and clickWait.
 */
export async function openBrowser({url, origin, height = 900, storage, timing = {}, headless = true, bundles = []}) {
  const t = {...TIMING};
  for (const k of Object.keys(TIMING)) if (timing[k] != null && !Number.isNaN(+timing[k])) t[k] = +timing[k];
  const bundle = await readFile(join(here, '../../dist/core.iife.js'), 'utf8').catch(() => { throw new Error('dist/core.iife.js is missing. Run npm run build first.'); });
  const browser = await chromium.launch({headless});
  const context = await browser.newContext({viewport: {width: START_WIDTH, height}, deviceScaleFactor: 1, acceptDownloads: false});
  await context.addInitScript(INIT);
  await context.addInitScript(bundle);
  for (const b of bundles) await context.addInitScript(b);
  if (storage && Object.keys(storage).length) await context.addInitScript(([s]) => { for (const [k, v] of Object.entries(s)) try { localStorage.setItem(k, v); } catch {} }, [storage]);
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

  // Requests in flight, for waiting until the network is quiet after a click.
  let inflight = new Set(), lastNet = 0;
  page.on('request', (r) => { inflight.add(r); lastNet = Date.now(); });
  const done = (r) => { inflight.delete(r); lastNet = Date.now(); };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  const quiet = async () => {
    const end = Date.now() + NETWORK_CAP;
    while (Date.now() < end) {
      if (!inflight.size && Date.now() - lastNet >= NETWORK_IDLE) return;
      await sleep(40);
    }
  };
  // pace: the least time between two page loads or clicks.
  let last = 0;
  const paced = async () => { const gap = last + t.pace - Date.now(); if (gap > 0) await sleep(gap); last = Date.now(); };

  const settle = async (extra = 0) => {
    await page.evaluate(async (extra) => {
      await document.fonts?.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const anims = (document.getAnimations?.() || []).filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity);
      await Promise.race([Promise.all(anims.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 600))]);
      if (extra) await new Promise((r) => setTimeout(r, extra));
    }, extra).catch(() => {});
  };
  const open = async (state, width, target = url) => {
    await page.setViewportSize({width: width || START_WIDTH, height});
    // Back to zero: storage left by an earlier click is cleared, then the init script sets --storage again.
    await page.evaluate((o) => { if (location.origin === o) { try { localStorage.clear(); sessionStorage.clear(); } catch {} } }, origin).catch(() => {});
    await paced();
    inflight = new Set();
    // A page that is reloading itself aborts our navigation: let its load finish, then go again.
    await page.goto(target, {waitUntil: 'load'}).catch(async (e) => {
      if (!/ERR_ABORTED|interrupted by another navigation/.test(e.message)) throw e;
      await page.waitForLoadState('load').catch(() => {});
      await page.goto(target, {waitUntil: 'load'});
    });
    await settle(t.wait);
    for (const a of state.actions || []) {
      await page.waitForSelector(a.click, {state: 'visible', timeout: t.clickTimeout});
      await paced();
      await page.click(a.click, {timeout: t.clickTimeout});
      await quiet();
      await settle(150);
      if (t.clickWait) await sleep(t.clickWait);
    }
  };
  // Some pages reload themselves when the width crosses a breakpoint (location.reload() in a resize handler).
  // resize() notices the new load, waits for it, and opens the state again at that width. Returns true then.
  let loads = 0;
  page.on('load', () => { loads++; });
  const resize = async (state, width, target = url) => {
    const before = loads;
    await page.setViewportSize({width, height});
    await settle();
    await sleep(50);
    if (loads === before && !(await page.evaluate(() => !document.body).catch(() => true))) return false;
    await page.waitForLoadState('load').catch(() => {});
    await open(state, width, target);
    return true;
  };
  return {browser, context, page, open, resize, settle, errors, timing: t};
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Languages whose text usually runs longest compared with English, most first.
const LONG_LANGUAGES = ['de', 'fi', 'nl', 'ru', 'fr', 'pl', 'el'];
const LANGUAGE_NAMES = {de: 'German', fi: 'Finnish', nl: 'Dutch', ru: 'Russian', fr: 'French', pl: 'Polish', el: 'Greek'};

/**
 * Real translations, where the app ships them: same-origin <link rel=alternate hreflang> pages, or a page that
 * answers Accept-Language with other text. The two longest languages are swept.
 */
async function localeVariants(page, open, state, origin, options) {
  if (options.longerText === false || options.locales === false) return [];
  const want = options.locales || LONG_LANGUAGES;
  const out = [];
  const alts = await page.evaluate(() => [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => ({lang: l.hreflang.toLowerCase(), href: l.href}))).catch(() => []);
  for (const lang of want) {
    if (out.length >= 2) break;
    const alt = alts.find((a) => a.lang === lang || a.lang.startsWith(lang + '-'));
    if (alt && new URL(alt.href).origin === origin) out.push({id: 'locale-' + lang, family: 'longer-text', grade: 'warning', order: 0, href: alt.href, label: `the ${LANGUAGE_NAMES[lang] || lang} page`, amount: LANGUAGE_NAMES[lang] || lang});
  }
  if (out.length) return out;
  // No alternates: does the server answer Accept-Language?
  const text = () => page.evaluate(() => [document.documentElement.lang, document.body.innerText.slice(0, 4000)]).catch(() => ['', '']);
  const [, base] = await text();
  for (const lang of want.slice(0, 3)) {
    if (out.length >= 2) break;
    await page.setExtraHTTPHeaders({'Accept-Language': lang});
    try { await open(state, START_WIDTH); } catch { continue; } finally { await page.setExtraHTTPHeaders({}); }
    const [htmlLang, body] = await text();
    if (body !== base && (htmlLang || '').toLowerCase().startsWith(lang)) out.push({id: 'locale-' + lang, family: 'longer-text', grade: 'warning', order: 0, headers: {'Accept-Language': lang}, label: `${LANGUAGE_NAMES[lang] || lang} (Accept-Language)`, amount: LANGUAGE_NAMES[lang] || lang});
  }
  return out;
}

/** n widths spread evenly across the list, ends included. */
export function spread(list, n) {
  if (list.length <= n) return [...list];
  return [...new Set(Array.from({length: n}, (_, i) => list[Math.round(i * (list.length - 1) / (n - 1))]))];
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
