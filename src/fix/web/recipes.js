// Web fix recipes: rule + measured cause → candidate CSS changes. Pure: the fixer gathers the facts (which
// properties the page's own CSS sets on the element and its ancestors, and how they lay out) and verifies every
// candidate in ResponsiveLint's own copy of the page before proposing it.
//
// A candidate: {id, title, target, set: {property: value}, remove: [property]}. target is 'self', 'parent' or
// 'sibling:<key>'. A property in `set` replaces the page's own declaration of it where there is one, and is added
// next to the declarations it replaces otherwise; `remove` drops declarations.
// Recipes never hide or shrink text: no display: none, no smaller font-size, no overflow: visible on a box that
// cuts text, no line clamps.

const px = (v) => (/^-?[\d.]+px$/.test(v || '') ? parseFloat(v) : null);
const fixedLength = (v) => !!v && /^-?[\d.]+(px|em|rem|vh|pt)$/.test(v);

/**
 * facts: {self, parent, siblings: [..]} where each node is {key, display, flexDirection, flexWrap, gridColumns,
 * whiteSpace, authored: {prop: value}} (authored = what the page's CSS declares, not computed).
 */
export function candidates(finding, facts) {
  const rule = finding.underlying || finding.rule;
  const m = finding.measured || {};
  const {self, parent} = facts;
  const out = [];
  const add = (c) => { if (!out.some((x) => x.id === c.id)) out.push(c); };
  const a = self?.authored || {};

  // 1. A fixed height cuts or spills text: let the box grow (height → min-height).
  if (rule === 'clipped-text' || rule === 'text-overlap' || rule === 'last-item-covered') {
    for (const [node, where] of [[self, 'self'], [parent, 'parent']]) {
      const h = node?.authored?.height;
      if (fixedLength(h)) add({id: `min-height-${where}`, title: `Let the box grow with its text: height: ${h} becomes min-height: ${h}`, target: where, set: {'min-height': h}, remove: ['height']});
      const mh = node?.authored?.['max-height'];
      if (fixedLength(mh) && rule === 'clipped-text') add({id: `max-height-${where}`, title: `Remove the cap on the box's height (max-height: ${mh})`, target: where, set: {}, remove: ['max-height']});
    }
  }

  // 2. A row that does not wrap squeezes or cuts its text: let the row wrap; let a nowrap neighbour wrap.
  if (rule === 'squashed-text' || rule === 'broken-word' || rule === 'clipped-text' || rule === 'list-overflow') {
    const row = parent && /flex/.test(parent.display) && !/column/.test(parent.flexDirection) && parent.flexWrap === 'nowrap';
    if (row) add({id: 'flex-wrap-parent', title: 'Let the row wrap, so the text gets a line of its own when there is no room beside it', target: 'parent', set: {'flex-wrap': 'wrap'}, near: ['display', 'flex-flow', 'flex-direction']});
    for (const sib of facts.siblings || []) {
      if (/nowrap/.test(sib.authored?.['white-space'] || '')) add({id: 'sibling-wrap-' + sib.key, title: `Let the neighbour (${sib.text || sib.key}) wrap instead of taking the width`, target: 'sibling:' + sib.key, set: {'white-space': 'normal'}});
      const w = sib.authored?.['min-width'] || sib.authored?.['flex-basis'];
      if (fixedLength(w) && px(w) !== 0) add({id: 'sibling-shrink-' + sib.key, title: `Let the neighbour (${sib.text || sib.key}) shrink below ${w}`, target: 'sibling:' + sib.key, set: {'min-width': '0'}});
    }
    // Grid: a fixed track next to the text takes the room. minmax(0, 1fr) is not the fix here (it lets the text
    // shrink further); the fixed track is.
  }

  // 3. A fixed width runs past the window or cuts its text: cap it at the container (max-width: 100%).
  if (rule === 'page-overflow' || (rule === 'clipped-text' && m.contentWidth > m.boxWidth)) {
    const w = a.width, mw = a['min-width'];
    if (fixedLength(w)) {
      // A block with a fixed width: the same cap as a maximum, so it looks the same where it fits and fills the
      // container where it does not. Otherwise cap it at the container, padding and border included.
      if (/^(block|flex|grid|table)$/.test(self?.display || '')) add({id: 'width-to-max-width', title: `Keep the box inside its container: width: ${w} becomes max-width: ${w}`, target: 'self', set: {'max-width': w}, remove: ['width']});
      add({id: 'max-width-self', title: `Keep the box inside its container: width: ${w} gets max-width: 100%`, target: 'self', set: {'max-width': '100%', 'box-sizing': 'border-box'}, near: ['width']});
    }
    if (fixedLength(mw)) add({id: 'min-width-self', title: `Let the box shrink below min-width: ${mw}`, target: 'self', set: {'min-width': '0'}});
    if (/nowrap/.test(a['white-space'] || '') && rule === 'page-overflow') add({id: 'wrap-self', title: 'Let the text wrap (white-space: nowrap keeps it on one line past the edge)', target: 'self', set: {'white-space': 'normal'}});
  }

  // 4. A word split because the box allows it anywhere: keep words whole when the box can give way.
  if (rule === 'broken-word') {
    const ow = a['overflow-wrap'] || a['word-wrap'] || a['word-break'];
    if (/anywhere|break-word|break-all/.test(ow || '')) {
      // Reset only what the page set: the defaults need no declaration.
      const set = {};
      for (const k of ['overflow-wrap', 'word-wrap', 'word-break']) if (a[k]) set[k] = 'normal';
      add({id: 'keep-words', title: `Keep words whole (${ow} lets the browser break inside a word)`, target: 'self', set, near: ['overflow-wrap', 'word-wrap', 'word-break']});
    }
    if (self && /flex|grid/.test(parent?.display || '')) add({id: 'min-content-self', title: 'Do not let the box shrink narrower than its longest word (min-width: min-content)', target: 'self', set: {'min-width': 'min-content'}, near: ['width', 'flex', 'flex-basis']});
  }

  // Smallest change first: fewest declarations touched.
  for (const c of out) c.remove = c.remove || [];
  const size = (c) => Math.max(Object.keys(c.set).length, c.remove.length); // a replacement counts once
  return out.sort((x, y) => size(x) - size(y));
}

/** Properties the recipes read from the page's own CSS. */
export const AUTHORED = ['display', 'flex-flow', 'flex-direction', 'flex', 'height', 'max-height', 'min-height', 'width', 'min-width', 'max-width', 'flex-basis', 'flex-wrap', 'white-space', 'overflow-wrap', 'word-wrap', 'word-break', 'font-size'];
