// The script-tag version.
//   <script src="responsivelint.js"></script>                  console findings, re-checked as the page changes
//   <script src="responsivelint.js" data-ui></script>          also outline problems on the page
//   <script src="responsivelint.js" data-sweep></script>       also sweep widths in a hidden copy of the page
//   <script src="responsivelint.js" data-ui="replay"></script> step through the findings, each from a fresh load
//   data-report="report.json"   replay a command-line report instead of the live findings
//   data-wait, data-click-wait, data-click-timeout, data-pace   timing in milliseconds, as on the command line
import {range} from '../core/range.js';
import {checkNow, detectEnvironment} from '../core/measure.js';
import {analyze, RULES} from '../core/analyze.js';
import {highlight} from '../core/highlight.js';
import {createBar} from '../core/bar.js';
import {recipe, START_WIDTH} from '../core/recipe.js';

const FRAME = 'responsivelint-frame';
const script = document.currentScript;
const opts = script ? script.dataset : {};

if (window.name === FRAME) {
  // Inside our own sweep frame: only measure when asked.
  window.__ResponsiveLintFrame = {checkNow};
} else {
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/.test(location.hostname) || location.protocol === 'file:';
  const api = window.ResponsiveLint = createApi();
  if (local || 'anywhere' in opts) {
    const start = async () => {
      api.check();
      const replaying = opts.ui === 'replay';
      if ('ui' in opts && !replaying) api.ui(true);
      if ('sweep' in opts && (!replaying || !opts.report)) await api.sweep();
      if (replaying) api.replay();
    };
    if (document.readyState === 'complete') setTimeout(start, 50); else addEventListener('load', () => setTimeout(start, 50));
  }
}

const TIMING = {wait: 300, clickWait: 300, clickTimeout: 3000, pace: 0};
const NETWORK_CAP = 5000, NETWORK_IDLE = 250;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (win, n = 2) => new Promise((r) => { const step = (k) => (k ? win.requestAnimationFrame(() => step(k - 1)) : r()); step(n); });

/** Timing from the script tag's data-wait, data-click-wait, data-click-timeout and data-pace, then from o. */
function timing(o = {}) {
  const t = {...TIMING};
  for (const k of Object.keys(TIMING)) {
    const v = o[k] ?? opts[k];
    if (v != null && v !== '' && Number.isFinite(+v) && +v >= 0) t[k] = +v;
  }
  return t;
}

/** Waits for fonts, two frames and finite animations, as the command line does, then extra ms. */
async function settle(win, extra = 0) {
  try {
    await win.document.fonts?.ready;
    await frames(win);
    const anims = (win.document.getAnimations?.() || []).filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity);
    await Promise.race([Promise.all(anims.map((a) => a.finished.catch(() => {}))), sleep(600)]);
  } catch {}
  if (extra) await sleep(extra);
}

/**
 * Counts the frame's fetch and XMLHttpRequest calls, so a step can wait until the network is quiet after a click,
 * and refuses writes (POST, PUT, PATCH, DELETE), as the command line does.
 */
function trackRequests(win) {
  let open = 0, last = 0;
  const bump = (d) => { open = Math.max(0, open + d); last = Date.now(); };
  const read = (m) => String(m || 'GET').toUpperCase();
  const safe = (m) => ['GET', 'HEAD', 'OPTIONS'].includes(read(m));
  try {
    const f = win.fetch;
    if (f) win.fetch = function (input, init) {
      const method = init?.method || (input && typeof input === 'object' && input.method);
      if (!safe(method)) return Promise.reject(new TypeError('ResponsiveLint replay blocks ' + read(method) + ' requests'));
      bump(1);
      return f.call(this, input, init).finally(() => bump(-1));
    };
    const X = win.XMLHttpRequest?.prototype;
    if (X) {
      const xopen = X.open, send = X.send;
      X.open = function (method, ...rest) { this.__rlMethod = method; return xopen.call(this, method, ...rest); };
      X.send = function (...a) {
        if (!safe(this.__rlMethod)) { this.abort(); return; }
        bump(1); this.addEventListener('loadend', () => bump(-1), {once: true});
        return send.apply(this, a);
      };
    }
  } catch {}
  return async () => {
    const end = Date.now() + NETWORK_CAP;
    while (Date.now() < end) { if (!open && Date.now() - last >= NETWORK_IDLE) return; await sleep(40); }
  };
}

/** Waits up to timeout ms for a visible element that matches the selector. */
async function waitFor(doc, selector, timeout) {
  const end = Date.now() + timeout;
  for (;;) {
    const el = doc.querySelector(selector);
    if (el) { const r = el.getBoundingClientRect(); if (r.width && r.height && doc.defaultView.getComputedStyle(el).visibility !== 'hidden') return el; }
    if (Date.now() > end) throw new Error(`no visible ${selector} after ${timeout} ms`);
    await sleep(50);
  }
}

function createApi() {
  const logged = new Set();
  const listeners = new Set();
  let current = [], sweepFindings = [], uiOn = false, timer = 0;

  const emit = (f) => listeners.forEach((fn) => { try { fn(f); } catch {} });

  function report(findings) {
    for (const f of findings) {
      if (logged.has(f.id)) continue;
      logged.add(f.id);
      emit(f);
      const color = f.severity === 'error' ? '#e5484d' : f.severity === 'warning' ? '#d08a12' : '#888';
      console.groupCollapsed(`%cResponsiveLint%c ${f.severity === 'error' ? '✖' : '▲'} ${f.rule}: ${f.title}`, 'font-weight:700', `color:${color}`);
      for (const e of f.elements) console.log(e.text ? `“${e.text}”` : e.key, document.querySelector(e.key) || e.key);
      console.log('where:', f.bands.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ') + ' px', f.states.join(' · '));
      if (f.measured) console.log('measured:', f.measured, f.expected ? ['neighbours:', f.expected] : '');
      console.log('why:', f.why);
      console.log('try:\n' + f.tries.map((t, i) => `${i + 1}. ${t}`).join('\n'));
      console.log('skill:', f.skill.name, f.skill.url);
      console.log('silence:', f.suppress);
      console.groupEnd();
    }
  }

  function check() {
    const snap = checkNow();
    const env = detectEnvironment();
    current = analyze([{state: {id: 'live', label: 'live page'}, width: snap.width, findings: snap.findings, measures: []}]).findings;
    report(current);
    if (env.is3D && !logged.has('3d')) { logged.add('3d'); console.info('ResponsiveLint: 3D detected (' + (env.frameworks.join(', ') || 'WebGL') + '). The 3D rule pack is not implemented yet.'); }
    if (uiOn) draw();
    return current;
  }

  const recheck = () => { clearTimeout(timer); timer = setTimeout(check, 500); };
  addEventListener('resize', recheck);
  addEventListener('click', recheck, true);
  new MutationObserver((m) => { if (m.some((r) => !(r.target instanceof Element && r.target.closest('[data-rl-overlay]')))) recheck(); })
    .observe(document.documentElement, {subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-expanded', 'open']});

  /** Sweep widths in a hidden same-origin copy of this page. */
  async function sweep({from = 320, to = 1920, step = 48} = {}) {
    const widths = range(from, to, step);
    const frame = document.createElement('iframe');
    frame.name = FRAME; frame.src = location.href; frame.setAttribute('data-rl-overlay', '');
    frame.style.cssText = `position:fixed;left:-20000px;top:0;height:${innerHeight}px;width:1280px;border:0;visibility:hidden`;
    document.body.append(frame);
    try {
      await new Promise((r, x) => { frame.onload = r; setTimeout(() => x(new Error('timeout')), 20000); });
      const win = frame.contentWindow;
      if (!win.__ResponsiveLintFrame) throw new Error('the page does not load this script in a frame');
      await settle(win, timing().wait);
      const snaps = [];
      for (const w of widths) {
        frame.style.width = w + 'px';
        await new Promise((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(() => setTimeout(r, 120))));
        const s = win.__ResponsiveLintFrame.checkNow();
        snaps.push({state: {id: 'sweep', label: 'width sweep'}, width: w, findings: s.findings, measures: s.measures});
      }
      sweepFindings = analyze(snaps).findings;
      report(sweepFindings);
      if (uiOn) draw();
      return sweepFindings;
    } catch (e) {
      console.info('ResponsiveLint: the width sweep could not run (' + e.message + '). Use the command line, npx responsivelint, for a full sweep.');
      return [];
    } finally { frame.remove(); }
  }

  // ---- overlay ----
  let layer = null;
  function draw() {
    layer?.remove();
    if (!uiOn) return;
    layer = document.createElement('div');
    layer.setAttribute('data-rl-overlay', '');
    layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none';
    const all = [...current, ...sweepFindings.filter((f) => !current.some((c) => c.id === f.id))];
    for (const f of current) {
      for (const inst of f.instances) {
        const r = inst.rect; if (!r) continue;
        const box = document.createElement('div');
        box.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.right - r.left}px;height:${r.bottom - r.top}px;outline:2px solid ${f.severity === 'error' ? '#e5484d' : '#d08a12'};outline-offset:1px;border-radius:2px`;
        box.title = f.title;
        layer.append(box);
      }
    }
    const panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;right:12px;bottom:12px;max-width:360px;max-height:50vh;overflow:auto;pointer-events:auto;background:hsla(0,0%,100%,.97);color:#1d1f24;border-radius:10px;box-shadow:0 6px 24px hsla(0,0%,0%,.18);font:12px/1.45 system-ui,sans-serif;padding:10px 12px';
    panel.innerHTML = `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="margin-right:auto">ResponsiveLint · ${all.length} finding${all.length === 1 ? '' : 's'}</b>${all.length ? '<button type="button" data-act="replay" style="border:1px solid hsla(220,15%,85%,1);border-radius:6px;background:none;cursor:pointer;font:inherit;padding:1px 8px">Replay</button>' : ''}<button type="button" data-act="close" style="border:0;background:none;cursor:pointer;font:inherit">×</button></div>`;
    panel.querySelector('[data-act=close]').onclick = () => api.ui(false);
    const rb = panel.querySelector('[data-act=replay]');
    if (rb) rb.onclick = () => api.replay(all);
    for (const f of all) {
      const row = document.createElement('div');
      row.style.cssText = 'padding:5px 0;border-top:1px solid hsla(220,15%,90%,1);cursor:pointer';
      const where = f.bands.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ') + ' px';
      const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
      row.innerHTML = `<span style="color:${f.severity === 'error' ? '#e5484d' : '#b37400'}">${f.severity === 'error' ? '✖' : '▲'}</span> ${esc(f.title)}<br><span style="color:#6b7280">${esc((f.elements[0]?.text || f.elements[0]?.key || '').slice(0, 50))} · ${where}</span><br><span style="color:#374151">Try: ${esc(f.tries[0])}</span> <a href="${esc(f.skill.url)}" target="_blank" rel="noopener" style="color:hsla(220,70%,45%,1);text-decoration:none">${esc(f.skill.name)}</a>`;
      row.onclick = () => document.querySelector(f.elements[0]?.key)?.scrollIntoView({block: 'center', behavior: 'smooth'});
      panel.append(row);
    }
    layer.append(panel);
    if (session) layer.style.display = 'none'; // the replay is open
    document.body.append(layer);
  }

  // ---- guided replay ----
  let session = null;

  async function loadReport(url) {
    const res = await fetch(url, {cache: 'no-store'});
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const r = await res.json();
    return r.findings || [];
  }

  /**
   * Steps through findings one at a time. Each step loads the page fresh in a visible same-origin frame at the
   * start width, applies the recipe's storage, waits, repeats the clicks, sets the finding's width and points at
   * the element. Findings come from the argument, data-report, or this page's own check and sweep.
   */
  async function replay(list, o = {}) {
    if (!list) {
      try { list = opts.report ? await loadReport(opts.report) : [...current, ...sweepFindings.filter((f) => !current.some((c) => c.id === f.id))]; }
      catch (e) { console.info('ResponsiveLint: could not load the report (' + e.message + ').'); return null; }
    }
    if (!list.length) { console.info('ResponsiveLint: nothing to replay.'); return null; }
    session?.close();
    if (layer) layer.style.display = 'none';
    const t = timing(o);
    const steps = list.map((f) => ({finding: f, recipe: f.replay || recipe(f, [{id: f.instances?.[0]?.state || 'live', label: 'live page', actions: []}], {url: location.href, route: null, storage: {}, height: innerHeight})}));
    const saved = new Map();
    const store = (k, v) => { try { if (!saved.has(k)) saved.set(k, localStorage.getItem(k)); localStorage.setItem(k, v); } catch {} };
    let index = -1, frame = null, token = 0, last = 0, closed = false;
    const paced = async () => { const gap = last + t.pace - Date.now(); if (gap > 0) await sleep(gap); last = Date.now(); };

    const shade = document.createElement('div');
    shade.setAttribute('data-rl-overlay', 'replay');
    shade.style.cssText = 'position:fixed;inset:0;z-index:2147483645;background:hsla(222,18%,10%,0.55)';
    const stage = document.createElement('div');
    stage.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;box-shadow:0 8px 32px hsla(0,0%,0%,0.35);background:hsla(0,0%,100%,1)';
    shade.append(stage);
    document.body.append(shade);
    const bar = createBar(document, {onPrev: () => go(index - 1), onNext: () => go(index + 1), onClose: () => close()});
    const BAR_SPACE = 204, GAP = 12;

    // Shows the frame at its real size, scaled down with a transform when it is larger than the window.
    const fit = (w, h) => {
      const s = Math.min(1, (innerWidth - 2 * GAP) / w, (innerHeight - BAR_SPACE - GAP) / h);
      frame.style.width = w + 'px'; frame.style.height = h + 'px';
      stage.style.width = w + 'px'; stage.style.height = h + 'px';
      stage.style.transform = `translate(${Math.round((innerWidth - w * s) / 2)}px, ${GAP}px) scale(${s})`;
      stage.dataset.scale = s.toFixed(3);
    };

    function url(r) {
      const u = new URL(r.url, location.href);
      return u.origin === location.origin ? u.href : location.origin + u.pathname + u.search + u.hash;
    }

    async function go(i) {
      if (closed || i < 0 || i >= steps.length) return null;
      const my = ++token; index = i;
      const {finding: f, recipe: r} = steps[i];
      const h = r.height || innerHeight;
      bar.update({finding: f, index: i, total: steps.length, width: r.width, busy: true});
      frame?.remove();
      for (const [k, v] of Object.entries(r.storage || {})) store(k, v);
      await paced();
      if (my !== token) return null;
      // A new frame each time, so every step starts from a fresh load.
      frame = document.createElement('iframe');
      frame.name = FRAME; frame.setAttribute('data-rl-overlay', 'replay-frame'); frame.title = 'ResponsiveLint replay';
      frame.style.cssText = 'display:block;border:0;background:hsla(0,0%,100%,1)';
      stage.append(frame);
      fit(r.startWidth || START_WIDTH, h);
      let note = '';
      try {
        await new Promise((ok, fail) => { frame.onload = ok; setTimeout(() => fail(new Error('the page took over 20 s to load')), 20000); frame.src = url(r); });
        if (my !== token) return null;
        const win = frame.contentWindow, doc = frame.contentDocument;
        if (!doc) throw new Error('the frame is not on the same site');
        const quiet = trackRequests(win);
        await settle(win, t.wait);
        for (const a of r.actions || []) {
          const el = await waitFor(doc, a.click, t.clickTimeout);
          if (my !== token) return null;
          await paced();
          el.click();
          await quiet();
          await settle(win, 150);
          if (t.clickWait) await sleep(t.clickWait);
        }
        fit(r.width, h);
        await settle(win);
        if (my !== token) return null;
        const inst = (f.instances || []).find((x) => x.width === r.width && x.state === r.state && x.rect);
        const shown = highlight(doc, f, {width: r.width, rect: inst?.rect});
        if (!shown.found) note = 'The element is not on the page at this width.';
        if (!(r.actions || []).length && !f.replay) note = note || 'Shown in the starting state: clicks made on the live page are not recorded.';
      } catch (e) {
        note = 'Could not repeat the steps: ' + e.message;
      }
      if (my !== token) return null;
      bar.update({finding: f, index: i, total: steps.length, width: r.width, note});
      shade.dataset.step = String(i);
      return {index: i, note, frame};
    }

    function close() {
      if (closed) return; closed = true; token++;
      bar.remove(); shade.remove();
      for (const [k, v] of saved) try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {}
      if (session === api_) { session = null; draw(); }
    }
    const api_ = {go, close, get index() { return index; }, get frame() { return frame; }, steps: steps.map((s) => s.recipe), done: null};
    session = api_;
    api_.done = go(o.start || 0);
    await api_.done;
    return api_;
  }

  return {
    check, sweep, replay,
    ui(on = true) { uiOn = !!on; draw(); return uiOn; },
    on(event, fn) { if (event === 'finding') listeners.add(fn); return () => listeners.delete(fn); },
    get findings() { return [...current, ...sweepFindings]; },
    rules: RULES,
  };
}
