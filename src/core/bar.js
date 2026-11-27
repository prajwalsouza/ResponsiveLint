// The replay bar: Previous, "n of N", Next and close, with the finding's title, where it happens and the first
// thing to try. It lives in a shadow root so the page's styles cannot reach it, and it is never measured.
import {TOKENS} from './highlight.js';

const T = {
  bg: 'hsla(222, 18%, 13%, 0.96)',
  fg: 'hsla(0, 0%, 100%, 0.95)',
  muted: 'hsla(220, 12%, 72%, 1)',
  line: 'hsla(0, 0%, 100%, 0.14)',
  hover: 'hsla(0, 0%, 100%, 0.08)',
  link: 'hsla(212, 92%, 72%, 1)',
  shadow: 'hsla(0, 0%, 0%, 0.28)',
};

const CSS = `
  :host { all: initial; }
  .bar { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 2147483647; box-sizing: border-box;
    width: min(560px, calc(100vw - 16px)); background: ${T.bg}; color: ${T.fg}; border-radius: 12px; padding: 10px 12px;
    box-shadow: 0 8px 28px ${T.shadow}; font: 13px/1.45 system-ui, -apple-system, sans-serif; }
  .nav { display: flex; align-items: center; gap: 6px; }
  button { all: unset; cursor: pointer; padding: 3px 10px; border-radius: 7px; border: 1px solid ${T.line}; color: ${T.fg}; font: inherit; }
  button:hover:not([disabled]) { background: ${T.hover}; }
  button[disabled] { opacity: .4; cursor: default; }
  button.close { border-color: transparent; margin-left: auto; padding: 3px 8px; font-size: 16px; line-height: 1; }
  .count { color: ${T.muted}; min-width: 56px; text-align: center; font-variant-numeric: tabular-nums; }
  .title { margin-top: 8px; font-weight: 600; display: flex; gap: 8px; align-items: baseline; }
  .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; transform: translateY(-1px); }
  .where, .note, .skill { color: ${T.muted}; margin-top: 2px; }
  .try { margin-top: 4px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  a { color: ${T.link}; text-decoration: none; }
  a:hover { text-decoration: none; opacity: .85; }
  [hidden] { display: none !important; }
`;

export const fmtWhere = (f) => (f.bands || []).map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ') + ' px';

/** createBar(doc, {onPrev, onNext, onClose}) → {update({finding, index, total, width, note, busy}), remove()} */
export function createBar(doc, {onPrev, onNext, onClose} = {}) {
  const host = doc.createElement('div');
  host.setAttribute('data-rl-overlay', 'bar');
  const root = host.attachShadow({mode: 'open'});
  root.innerHTML = `<style>${CSS}</style><div class="bar" role="dialog" aria-label="ResponsiveLint replay">
    <div class="nav"><button class="prev" type="button">‹ Previous</button><span class="count"></span><button class="next" type="button">Next ›</button>
    <button class="close" type="button" aria-label="Close">×</button></div>
    <div class="title"><span class="dot"></span><span class="text"></span></div>
    <div class="where"></div><div class="try"></div><div class="skill"></div><div class="note" hidden></div></div>`;
  const $ = (s) => root.querySelector(s);
  $('.prev').onclick = () => onPrev?.();
  $('.next').onclick = () => onNext?.();
  $('.close').onclick = () => onClose?.();
  const key = (e) => {
    if (e.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    if (e.key === 'ArrowRight') onNext?.(); else if (e.key === 'ArrowLeft') onPrev?.(); else if (e.key === 'Escape') onClose?.(); else return;
    e.preventDefault();
  };
  doc.addEventListener('keydown', key, true);
  (doc.body || doc.documentElement).append(host);

  return {
    host,
    update({finding: f, index, total, width, note, busy}) {
      $('.count').textContent = `${index + 1} of ${total}`;
      $('.prev').disabled = busy || index <= 0;
      $('.next').disabled = busy || index >= total - 1;
      $('.dot').style.background = TOKENS[f.severity] || TOKENS.error;
      $('.text').textContent = f.title;
      const states = (f.states || []).join(' · ');
      $('.where').textContent = `${fmtWhere(f)}${states ? ' · ' + states : ''}${width ? ` · shown at ${width} px` : ''}`;
      $('.try').textContent = f.tries?.[0] ? 'Try: ' + f.tries[0] : '';
      const sk = $('.skill');
      sk.textContent = '';
      if (f.skill?.url) { const a = doc.createElement('a'); a.href = f.skill.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = f.skill.name; sk.append('Fix skill: ', a); }
      $('.note').hidden = !(note || busy);
      $('.note').textContent = busy ? 'Loading from the start…' : note || '';
    },
    remove() { doc.removeEventListener('keydown', key, true); host.remove(); },
  };
}
