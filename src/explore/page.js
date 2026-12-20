// In-page helpers for state discovery. They find what a reader can click, using standard signals only,
// and describe the layout so that the command line can tell whether a click changed it.
import {INTERACTIVE_SELECTOR, elementKey, createContext, label} from '../core/dom.js';

const DANGEROUS = /\b(delete|remove|destroy|erase|log ?out|sign ?out|unsubscribe|pay|purchase|buy|checkout|submit|send|publish|reset)\b/i;

/** Candidates for interaction, one representative per group of structurally identical siblings. */
export function discoverCandidates({limit = 60} = {}) {
  const ctx = createContext();
  const found = new Set();
  const nodes = [...document.querySelectorAll(INTERACTIVE_SELECTOR)];
  // Elements that look clickable without saying so: a pointer cursor and no interactive ancestor.
  for (const el of document.body.querySelectorAll('div,span,li,img,svg,label,h1,h2,h3,h4,p')) {
    if (nodes.length > 4000) break;
    if (el.closest(INTERACTIVE_SELECTOR)) continue;
    if (getComputedStyle(el).cursor === 'pointer' && !(el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer')) nodes.push(el);
  }
  const groups = new Map();
  for (const el of nodes) {
    if (!(el instanceof Element) || found.has(el) || el.closest('[data-rl-overlay]')) continue;
    found.add(el);
    if (el.closest('[data-rl-never]') || el.matches('[disabled],[aria-disabled=true]')) continue;
    if (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea,select')) continue; // never type
    if (el.form && (el.type === 'submit' || el.type === 'image')) continue; // includes controls linked by form=id
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || ctx.hidden(el)) continue;
    const name = label(el, (el.textContent || '').trim());
    if (DANGEROUS.test(name)) continue;
    let href = null;
    if (el.matches('a[href]')) {
      const url = new URL(el.getAttribute('href'), location.href);
      if (url.origin !== location.origin || el.hasAttribute('download') || el.target === '_blank') continue;
      if (url.pathname !== location.pathname) continue; // other pages are listed as pages, not states
      href = url.hash;
    }
    // Structural signature: tag, role, and the parent's tag and child count. Siblings that share it are
    // usually the same control repeated (list items, sentences), so one of them stands for the group.
    const sig = [el.tagName, el.getAttribute('role') || '', el.parentElement?.tagName || '', el.className && typeof el.className === 'string' ? el.className.split(/\s+/).sort().join('.') : ''].join('|');
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push({key: elementKey(el), label: name || el.tagName.toLowerCase(), role: el.getAttribute('role') || el.tagName.toLowerCase(),
      expanded: el.getAttribute('aria-expanded'), href, area: Math.round(r.width * r.height), top: Math.round(r.top + scrollY)});
  }
  const out = [];
  for (const list of groups.values()) out.push({...list[0], repeats: list.length});
  // Native and ARIA toggles first, then the rest by how high on the page they sit.
  out.sort((a, b) => (b.expanded != null) - (a.expanded != null) || a.top - b.top);
  return out.slice(0, limit);
}

/** A compact description of the visible layout, used to measure how much an action changed. */
export function layoutSignature({max = 2500} = {}) {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  for (let el = walker.currentNode; el && out.length < max; el = walker.nextNode()) {
    if (!(el instanceof HTMLElement) || el.closest('[data-rl-overlay]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 400) continue;
    const s = getComputedStyle(el);
    if (s.visibility !== 'visible' || +s.opacity < 0.05) continue;
    out.push([elementKey(el), Math.round(r.left + scrollX), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)]);
  }
  return {url: location.href, hash: location.hash, boxes: out};
}
