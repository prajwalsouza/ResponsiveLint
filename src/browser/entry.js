// The script-tag version.
//   <script src="responsivelint.js"></script>                  console findings, re-checked as the page changes
//   <script src="responsivelint.js" data-ui></script>          also outline problems on the page
//   <script src="responsivelint.js" data-sweep></script>       also sweep widths in a hidden copy of the page
import {checkNow, detectEnvironment} from '../core/measure.js';
import {analyze, RULES} from '../core/analyze.js';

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
    const start = () => {
      api.check();
      if ('ui' in opts) api.ui(true);
      if ('sweep' in opts) api.sweep();
    };
    if (document.readyState === 'complete') setTimeout(start, 50); else addEventListener('load', () => setTimeout(start, 50));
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
    const frame = document.createElement('iframe');
    frame.name = FRAME; frame.src = location.href; frame.setAttribute('data-rl-overlay', '');
    frame.style.cssText = `position:fixed;left:-20000px;top:0;height:${innerHeight}px;width:1280px;border:0;visibility:hidden`;
    document.body.append(frame);
    try {
      await new Promise((r, x) => { frame.onload = r; setTimeout(() => x(new Error('timeout')), 20000); });
      const win = frame.contentWindow;
      if (!win.__ResponsiveLintFrame) throw new Error('the page does not load this script in a frame');
      const snaps = [];
      for (let w = from; w <= to; w += step) {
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
    panel.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px"><b>ResponsiveLint · ${all.length} finding${all.length === 1 ? '' : 's'}</b><button type="button" style="border:0;background:none;cursor:pointer;font:inherit">×</button></div>`;
    panel.querySelector('button').onclick = () => api.ui(false);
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
    document.body.append(layer);
  }

  return {
    check, sweep,
    ui(on = true) { uiOn = !!on; draw(); return uiOn; },
    on(event, fn) { if (event === 'finding') listeners.add(fn); return () => listeners.delete(fn); },
    get findings() { return [...current, ...sweepFindings]; },
    rules: RULES,
  };
}
