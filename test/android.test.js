// Android no-device mode: the snapshots the Kotlin library wrote for the planted and clean Compose screens
// (fixtures/android, made by `cd android && ./gradlew testDebugUnitTest`) give exactly the planted findings.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readSnapshots, analyzeAndroid} from '../src/android/analyze.js';
import {pointFindings} from '../src/core/rules.js';

const report = analyzeAndroid(await readSnapshots('fixtures/android'));
const planted = report.findings.filter((f) => f.states.includes('Planted · start'));
const find = (rule, key) => planted.find((f) => f.rule === rule && f.elements.some((e) => e.key === key));

test('the planted Compose screen gives its three bugs, each at the sizes where it happens', () => {
  const overlap = find('text-overlap', '#badge');
  assert.ok(overlap, 'badge over the title');
  assert.equal(overlap.severity, 'error');
  assert.ok(overlap.widths.includes(320) && !overlap.widths.includes(800), 'narrow widths only: ' + overlap.widths);
  const squashed = find('squashed-text', '#description');
  assert.ok(squashed && squashed.widths.includes(320) && !squashed.widths.includes(800), 'description squeezed at narrow widths');
  const cut = find('clipped-text', '#setting');
  assert.ok(cut, 'setting label cut');
  assert.equal(cut.title, 'Text cut off at larger font sizes');
  assert.equal(cut.severity, 'warning', 'an ellipsis that appears only at large font scales is a warning');
  assert.deepEqual(cut.fontScales, [1.5, 2]);
  assert.equal(planted.filter((f) => f.pack !== 'stress').length, 3, planted.map((f) => f.rule + ' ' + f.elements[0].key).join(', '));
});

test('the clean Compose screen has no findings', () => {
  assert.deepEqual(report.findings.filter((f) => f.states.includes('Clean · start')).map((f) => f.rule), []);
});

test('the report speaks Android: dp, font scales, themes, Compose fixes and a render for each finding', () => {
  assert.equal(report.unit, 'dp');
  assert.deepEqual(report.fontScales, [1, 1.5, 2]);
  assert.deepEqual(report.themes.sort(), ['dark', 'light']);
  for (const f of report.findings) {
    assert.match(f.suppress, /^Modifier\.responsiveLintIgnore/);
    assert.ok(!/\bCSS\b|flex-wrap|position: absolute/.test(f.tries.join(' ')), 'no CSS advice: ' + f.tries[0]);
    assert.ok(f.evidence?.screenshot?.endsWith('.png') && f.evidence.rect, 'render and box for ' + f.rule);
  }
});

test('font scale is a sweep axis: text that breaks at one font scale only is an outlier', () => {
  const scales = [0.85, 1, 1.15, 1.3, 1.5, 1.8, 2];
  const snap = (fs) => {
    const odd = fs === 1.3; // squeezed at 1.3 only, as when a breakpoint flips the layout at that font size
    const lines = odd ? 6 : 2;
    const rects = Array.from({length: lines}, (_, i) => ({left: 16, top: 16 + i * 20, right: odd ? 60 : 300, bottom: 36 + i * 20}));
    return {format: 'responsivelint-snapshot/1', platform: 'android', state: {id: 's/start', label: 'S · start'}, width: 360, height: 800,
      fontScale: fs, theme: 'light', texts: [{key: '#body', text: 'Plan the week and review your goals', rects, z: 0, within: []}], clips: [], controls: []};
  };
  const r = analyzeAndroid(scales.map(snap));
  const f = r.findings.find((x) => x.axis === 'font' && x.rule === 'width-outlier');
  assert.ok(f, JSON.stringify(r.findings.map((x) => [x.axis, x.rule])));
  assert.deepEqual(f.fontBands, [[1.3, 1.3]]);
  assert.equal(f.title, 'Breaks only in a narrow band of font sizes');
});

test('the shared rules read a snapshot with no DOM: overlap with draw order, and ignore', () => {
  const t = (key, left, z, ignore) => ({key, text: key + ' label text', rects: [{left, top: 0, right: left + 100, bottom: 20}], z, within: [], ignore});
  const {findings} = pointFindings({texts: [t('#a', 0, 0), t('#b', 40, 1)]});
  assert.equal(findings.length, 1);
  assert.equal(findings[0].onTop.key, '#b', 'the later-drawn text is on top');
  assert.equal(pointFindings({texts: [t('#a', 0, 0, ['text-overlap']), t('#b', 40, 1)]}).findings.length, 0);
});

test('the en-XA pseudo-locale is a longer-text variant: tabs that fit in English are cut', () => {
  const tabs = report.findings.filter((f) => f.rule === 'longer-text' && f.states.includes('Tabs · start'));
  assert.ok(tabs.length >= 1, JSON.stringify(report.findings.map((f) => [f.rule, f.states])));
  for (const f of tabs) { assert.equal(f.underlying, 'clipped-text'); assert.equal(f.severity, 'warning'); assert.deepEqual(f.locales, ['en-XA']); }
  assert.ok(!report.findings.some((f) => f.rule !== 'longer-text' && f.states.includes('Tabs · start')), 'English tabs have no findings');
});
