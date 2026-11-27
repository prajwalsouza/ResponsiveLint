// The replay recipe of a finding. Shared by the command line and the script tag.

export const START_WIDTH = 1280;

/**
 * Everything needed to reproduce a finding from zero: load url at startWidth (with storage), do the clicks in
 * actions, then set the width. width is a checked width inside the finding's first band in that state, nearest
 * the band's middle. url already includes route.
 */
export function recipe(f, states, {url, route, storage, height}) {
  const inst = f.instances[0];
  const state = states.find((s) => s.id === inst?.state) || states[0];
  const seen = f.instances.filter((i) => i.state === inst?.state).map((i) => i.width);
  const band = f.bands.find(([a, b]) => seen.some((w) => w >= a && w <= b)) || f.bands[0];
  const mid = (band[0] + band[1]) / 2;
  const inBand = seen.filter((w) => w >= band[0] && w <= band[1]);
  const width = (inBand.length ? inBand : seen.length ? seen : [Math.round(mid)]).reduce((best, w) => (Math.abs(w - mid) < Math.abs(best - mid) ? w : best));
  return {url, route, storage, width, height, startWidth: START_WIDTH, state: state.id, label: state.label, actions: state.actions || []};
}
