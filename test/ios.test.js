// iOS: the snapshots ResponsiveLintIOS writes from an XCUITest, read by the shared rules plus the native ones.
// Synthetic snapshots here prove each rule; the device test at the end of this file checks the fixture app's real device run.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeIOS} from '../src/ios/analyze.js';
import {iosFindings} from '../src/ios/rules.js';
import {pointFindings} from '../src/core/rules.js';
import {iconGroups} from '../src/core/icons.js';
import {attachmentPath} from '../src/ios/xcresult.js';
import {iosTerminalReport} from '../src/ios/report.js';

const R = (left, top, w, h) => ({left, top, right: left + w, bottom: top + h});
const WIDTHS = [[320, 568], [375, 667], [390, 844], [414, 896], [430, 932], [768, 1024], [1024, 768]];

/** One iOS snapshot. parts(width) returns {texts, elements, icons, ...} for that width. */
function snap(width, height, parts, {state = 'start', contentSize = 'default', screen = 'Planted', extra = {}} = {}) {
  return {format: 'responsivelint-snapshot/1', platform: 'ios', toolkit: 'xcuitest', screen,
    state: {id: `${screen}/${state}`, label: `${screen} · ${state}`}, width, height, window: {width, height},
    contentSize, theme: 'light', density: 1, device: {name: `${width} × ${height}`, kind: width >= 768 ? 'pad' : 'phone'},
    host: {device: 'iPhone12,1 414 × 896', scale: 0.8, simulated: true}, safeArea: {top: 20, left: 0, bottom: 0, right: 0},
    texts: [], clips: [], controls: [], elements: [], icons: [], overflow: null, ...parts(width, height), ...extra};
}

const el = (key, role, text, rect, more = {}) => ({key, role, text, rect, scrolls: false, enabled: true, focused: false, ignore: [], ...more});
const text = (key, s, rects, more = {}) => ({key, text: s, role: 'staticText', z: 0, within: ['app'], ignore: [], rects, enabled: true, ...more});

/** A composer row: #, @, + and a microphone drawn bigger. */
const composer = (y = 200) => {
  const names = ['Channel', 'Mention', 'Attach', 'Dictate'];
  return names.map((n, i) => {
    const big = n === 'Dictate';
    const x = 16 + i * 52, g = big ? 26 : 18;
    return {key: `button("${n}")`, text: n, rect: R(x, y, 44, 44), box: R(x + 22 - g / 2, y + 22 - g / 2, g, g), boxKind: 'ink', stroke: big ? 2.6 : 1.6, ignore: []};
  });
};

test('icon-size-inconsistency: the bigger microphone in a row of composer icons is the outlier, and the group is named', () => {
  const {findings} = pointFindings({width: 390, icons: composer()});
  assert.equal(findings.length, 1, JSON.stringify(findings));
  const f = findings[0];
  assert.equal(f.rule, 'icon-size-inconsistency');
  assert.equal(f.keys[0], 'button("Dictate")');
  assert.equal(f.measured.kind, 'size');
  assert.match(f.group.name, /row of 4 icons \(Channel, Mention, Attach, Dictate\)/);
  assert.equal(f.measured.unit, 'px', 'no platform: web units');
  assert.match(f.measured.how, /26 px at its largest \(26 × 26\) where 3 of its group are 18 \(18 × 18\): bigger/);
});

test('icon-size-inconsistency: a microphone at 1.25× fires; glyphs of different shapes but one visual size do not', () => {
  const at = (k, w, h) => ({key: `button("${k}")`, text: k, rect: R(16 + 52 * ['tag', 'mention', 'add', 'mic'].indexOf(k), 200, 48, 48),
    box: R(0, 0, w, h), boxKind: 'ink', ignore: []});
  // Equal visual size, different shapes: a wide #, a round @, a square +, a tall mic.
  const same = [at('tag', 16, 14), at('mention', 16, 16), at('add', 16, 16), at('mic', 11, 16)];
  assert.equal(pointFindings({icons: same}).findings.length, 0, JSON.stringify(pointFindings({icons: same}).findings));
  const big = [at('tag', 16, 14), at('mention', 16, 16), at('add', 16, 16), at('mic', 14, 20)];
  const f = pointFindings({icons: big}).findings;
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.equal(f[0].keys[0], 'button("mic")');
  // The microphone far to the right of the others (a spacer between) is still in their toolbar.
  const far = big.map((i) => i.key.includes('mic') ? {...i, rect: R(350, 200, 48, 48)} : i);
  assert.equal(pointFindings({icons: far}).findings[0]?.keys[0], 'button("mic")');
});

test('icon-size-inconsistency: equal icons, two-icon rows and rows with no majority are left alone', () => {
  const same = composer().map((i) => ({...i, box: R(i.rect.left + 13, i.rect.top + 13, 18, 18), stroke: 1.6}));
  assert.equal(pointFindings({icons: same}).findings.length, 0);
  assert.equal(pointFindings({icons: composer().slice(2)}).findings.length, 0, 'two icons: no majority to compare with');
  const mixed = composer().map((i, k) => ({...i, box: R(i.rect.left, i.rect.top, 14 + 4 * k, 14 + 4 * k), stroke: undefined}));
  assert.equal(pointFindings({icons: mixed}).findings.length, 0, 'four different sizes: no reference');
});

test('icon-size-inconsistency: a role repeated across the screen (every row chevron) is a group too, on web and Android snapshots', () => {
  // Web-style keys with nth-child, Android-style rects without a glyph box: the rule reads either.
  const icons = [0, 1, 2, 3].map((i) => ({key: `#list>li:nth-child(${i + 1})>svg`, rect: R(300, 20 + i * 120, i === 2 ? 20 : 16, i === 2 ? 20 : 16)}));
  const groups = iconGroups(icons);
  assert.ok(groups.some((g) => g.kind === 'repeated'));
  const {findings} = pointFindings({width: 360, icons});
  assert.equal(findings.length, 1);
  assert.equal(findings[0].keys[0], '#list>li:nth-child(3)>svg');
  // Weight is a stricter second signal: half again as thick and a whole unit more, on glyphs of 16 or more.
  const weight = [1.5, 1.5, 1.5, 2.5].map((s, i) => ({key: `#bar>svg:nth-child(${i + 1})`, rect: R(10 + i * 40, 10, 24, 24), stroke: s}));
  const w = pointFindings({platform: 'web', icons: weight}).findings;
  assert.equal(w.length, 1);
  assert.equal(w[0].measured.kind, 'weight');
  assert.match(w[0].measured.how, /2\.5 px thick/);
  // A wandering pixel estimate (1.6 against 2.1, as read on a device) does not fire.
  const noisy = [1.6, 1.7, 1.6, 2.1].map((s, i) => ({key: `#bar>svg:nth-child(${i + 1})`, rect: R(10 + i * 40, 10, 24, 24), stroke: s}));
  assert.equal(pointFindings({icons: noisy}).findings.length, 0);
});

/** A planted screen: each native rule's bug, at every width. */
function planted(width, height) {
  const narrow = width < 500;
  const body = narrow ? [R(44, 300, width - 60, 20), R(44, 322, width - 90, 20)] : [R(44, 300, 400, 20)];
  return {
    safeArea: {top: 20, left: 0, bottom: 0, right: 0},
    texts: [
      text('#offline', 'Offline', [R(16, 4, 60, 14)]),
      text('staticText("Your weekly summary")', 'Your weekly summary is ready to read whenever you have a moment', body),
      text('staticText("Last synced")', 'Last synced five minutes ago', [R(16, 400, 200, 18)], {contrast: {ratio: 1.9, fg: '#c7c7c7', bg: '#ffffff', large: false}}),
      text('staticText("Readable")', 'Readable caption text', [R(16, 440, 200, 18)], {contrast: {ratio: 12.6, fg: '#222222', bg: '#ffffff', large: false}}),
    ],
    icons: [...composer(200), {key: '#info.circle', name: 'info.circle', text: 'Info', rect: R(16, narrow ? 311 : 300, 20, 20), box: R(16, narrow ? 311 : 300, 20, 20), boxKind: 'frame', ignore: []}],
    elements: [
      el('#offline', 'staticText', 'Offline', R(16, 4, 60, 14), {ignore: ['off-scale-spacing']}),
      ...composer(200).map((i) => el(i.key, 'button', i.text, i.rect)),
      el('button("Dismiss tip")', 'button', 'Dismiss tip', R(300 - 24, 120, 24, 24)),
      el('staticText("Spacing above")', 'staticText', 'Spacing above', R(16, 500, 200, 20)),
      el('staticText("Spacing below")', 'staticText', 'Spacing below', R(16, 533, 200, 20)),
    ],
    controls: [],
  };
}

const sweepOf = (fn, opts) => WIDTHS.map(([w, h]) => snap(w, h, fn, opts));

test('the planted iOS screen gives each native rule, and the icon group comes first in the report', () => {
  const report = analyzeIOS(sweepOf(planted), {spacingScale: [0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]});
  const rules = new Set(report.findings.map((f) => f.rule));
  for (const r of ['icon-size-inconsistency', 'small-tap-target', 'under-safe-area', 'icon-misaligned', 'off-scale-spacing', 'low-contrast']) assert.ok(rules.has(r), r + ' in ' + [...rules]);
  assert.equal(report.findings[0].rule, 'icon-size-inconsistency', 'first in the report');
  assert.equal(report.unit, 'pt');
  const mis = report.findings.find((f) => f.rule === 'icon-misaligned');
  assert.ok(mis.widths.includes(320) && !mis.widths.includes(1024), 'only where the text wraps: ' + mis.widths);
  assert.match(mis.tries[0], /firstTextBaseline/);
  const spacing = report.findings.find((f) => f.rule === 'off-scale-spacing');
  assert.equal(spacing.severity, 'warning', 'a declared scale makes it a warning');
  assert.equal(spacing.elements[0].key, 'staticText("Spacing below")');
  assert.equal(spacing.measured.gap, 13);
  assert.equal(report.findings.find((f) => f.rule === 'low-contrast').severity, 'error', 'under 3:1');
  assert.ok(!report.findings.some((f) => f.elements[0].key === 'staticText("Readable")'));
  for (const f of report.findings) {
    assert.ok(!/\bCSS\b|flex-wrap|position: absolute/.test(f.tries.join(' ')), 'SwiftUI advice: ' + f.tries[0]);
    assert.ok(f.skill.file.startsWith('agents/skills/'), f.rule);
    assert.match(f.suppress, /rl-ignore=/);
  }
  const term = iosTerminalReport(report);
  assert.match(term.split('\n')[2], /icon-size-inconsistency/);
  assert.match(term, /group\s+the row of 4 icons/);
});

test('under-keyboard: the focused field and the send button in its row', () => {
  const s = snap(414, 896, () => ({
    keyboard: R(0, 560, 414, 336),
    elements: [el('#message', 'textField', 'Message', R(16, 820, 300, 44), {focused: true}), el('button("Send")', 'button', 'Send', R(324, 820, 74, 44)),
      el('staticText("Above")', 'staticText', 'Above', R(16, 100, 100, 20))],
  }));
  const f = iosFindings(s).filter((x) => x.rule === 'under-keyboard');
  assert.deepEqual(f.map((x) => x.keys[0]).sort(), ['#message', 'button("Send")']);
});

test('under-safe-area: content in the status bar or over the home indicator, but not backgrounds or scrolling content', () => {
  const s = snap(390, 844, () => ({
    safeArea: {top: 47, left: 0, bottom: 34, right: 0},
    elements: [
      el('#offline', 'staticText', 'Offline', R(16, 10, 60, 20)),
      el('#tabbar', 'button', 'Home', R(0, 800, 100, 44)),
      el('#row', 'staticText', 'Row in a list', R(16, 820, 200, 30), {scrolls: true}),
      el('#bg', 'image', '', R(0, 0, 390, 844)),
      el('#ok', 'staticText', 'Fine', R(16, 60, 60, 20)),
    ],
  }));
  const f = iosFindings(s).filter((x) => x.rule === 'under-safe-area');
  assert.deepEqual(f.map((x) => [x.keys[0], x.measured.edge]), [['#offline', 'top'], ['#tabbar', 'bottom']]);
});

test('small-tap-target: buttons under 44 pt, rows under 44 pt tall, not inline links or disabled controls', () => {
  const s = snap(390, 844, () => ({
    texts: [], elements: [
      el('a', 'button', 'Close', R(10, 10, 30, 30)), el('b', 'button', 'OK', R(10, 50, 88, 44)), el('c', 'cell', 'Row', R(0, 100, 390, 36)),
      el('d', 'link', 'terms', R(40, 200, 40, 17)), el('t', 'staticText', 'Read the terms first', R(10, 200, 200, 17)),
      el('e', 'button', 'Off', R(10, 300, 20, 20), {enabled: false}),
    ],
  }));
  assert.deepEqual(iosFindings(s).filter((x) => x.rule === 'small-tap-target').map((x) => x.keys[0]), ['a', 'c']);
});

test('Dynamic Type accessibility XL is a larger-text variant: what breaks only there', () => {
  const base = (w, h) => ({texts: [text('#t', 'Settings', [R(16, 40, 80, 20)])], clips: []});
  const big = (w, h) => ({texts: [text('#t', 'Settings', [R(16, 40, 80, 30)])],
    clips: [{key: '#t', text: 'Settings', rect: R(16, 40, 80, 30), clipsX: false, clipsY: true, ellipsis: false, cut: true, contentWidth: null, boxWidth: 80, contentHeight: null, boxHeight: 30, kind: 'maxLines', ignore: []}]});
  const report = analyzeIOS([...sweepOf(base), ...sweepOf(big, {contentSize: 'accessibilityExtraLarge'})]);
  const f = report.findings.find((x) => x.rule === 'larger-text');
  assert.ok(f, JSON.stringify(report.findings.map((x) => x.rule)));
  assert.equal(f.underlying, 'clipped-text');
  assert.deepEqual(f.contentSizes, ['AX XL']);
  assert.match(f.tries[0], /ScaledMetric/);
  assert.ok(!report.findings.some((x) => x.rule === 'clipped-text'), 'not at the default size');
});

test('the shared sweep rules run on iOS: a label squeezed at one size only is a width outlier', () => {
  const fn = (w) => ({texts: [text('#body', 'Plan the week and review your goals', w === 390
    ? Array.from({length: 6}, (_, i) => R(16, 16 + i * 20, 60, 20)) : [R(16, 16, 300, 20), R(16, 36, 120, 20)])]});
  const report = analyzeIOS(sweepOf(fn));
  const f = report.findings.find((x) => x.rule === 'width-outlier');
  assert.ok(f, JSON.stringify(report.findings.map((x) => x.rule)));
  assert.deepEqual(f.widths, [390]);
  assert.deepEqual(f.sizes, ['390 × 844']);
});

test('attachment names map back to snapshot paths, and nothing else does', () => {
  assert.equal(attachmentPath('rl__Planted__tap-Show-details__w320-h568-default-light.json'), 'Planted/tap-Show-details/w320-h568-default-light.json');
  assert.equal(attachmentPath('rl__Planted__start__w320-h568-default-light_0_1F2E3D4C-1111-2222-3333-444455556666.png'), 'Planted/start/w320-h568-default-light.png');
  assert.equal(attachmentPath('Screenshot 1.png'), null);
  assert.equal(attachmentPath('rl__..__x__y.json'), null);
});

// The Swift half writes these: `RL_WRITE_FIXTURE=fixtures/ios/synthetic swift test` renders the planted screen's
// accessibility tree and pixels through the same Builder the device collector uses.
import {readSnapshots} from '../src/ios/analyze.js';
import {existsSync} from 'node:fs';

test('Swift-written snapshots of the planted screen give exactly one finding per planted rule, icon group first', async () => {
  const snapshots = await readSnapshots('fixtures/ios/synthetic');
  for (const snapshot of snapshots) for (const icon of snapshot.icons) {
    assert.equal(icon.boxKind, icon.ink ? 'ink' : 'frame');
    assert.deepEqual(icon.box, icon.ink ?? icon.rect);
  }
  const report = analyzeIOS(snapshots);
  assert.deepEqual(report.findings.map((f) => [f.rule, f.elements[0].key]), [
    ['icon-size-inconsistency', 'button("Dictate")'],
    ['inconsistent-pair-gap', '#row.icon[4]'],
    ['tap-padding-in-layout', 'button("Channel")'],
    ['under-safe-area', '#fixture.offline'],
    ['low-contrast', 'staticText("Last synced five minutes ago")'],
    ['small-tap-target', 'button("Dismiss tip")'],
    ['off-scale-spacing', 'staticText("Spacing below")'],
    ['icon-misaligned', '#fixture.info'],
  ]);
  assert.deepEqual(report.findings.find((f) => f.rule === 'icon-misaligned').widths, [320, 375, 390], 'only where the text wraps');
  assert.equal(report.findings[0].measured.kind, 'size');
});

// A real device run of the fixture app (ios/scripts/run-fixture.sh), copied to fixtures/ios/device when there is one.
test('device run of the fixture app: every planted rule fires on Planted, nothing above a note on Clean', {skip: !existsSync('fixtures/ios/device') && 'no device run in fixtures/ios/device yet'}, async () => {
  const report = analyzeIOS(await readSnapshots('fixtures/ios/device'));
  const planted = report.findings.filter((f) => f.states.some((s) => s.startsWith('Planted')));
  for (const r of ['icon-size-inconsistency', 'inconsistent-pair-gap', 'tap-padding-in-layout', 'small-tap-target', 'under-safe-area', 'under-keyboard', 'icon-misaligned', 'off-scale-spacing', 'low-contrast'])
    assert.ok(planted.some((f) => f.rule === r || f.underlying === r), r);
  assert.equal(report.findings[0].rule, 'icon-size-inconsistency');
  const clean = report.findings.filter((f) => f.states.some((s) => s.startsWith('Clean')) && f.severity !== 'info');
  assert.deepEqual(clean.map((f) => f.rule + ' ' + f.elements[0].key), []);
});


/** Rows of icon → label pairs on one screen: `gaps` gives each row's visible gap. */
const pairRows = (gaps, {y0 = 100, kind = 'icon'} = {}) => () => {
  const elements = [], icons = [], texts = [];
  gaps.forEach((g, i) => {
    const y = y0 + i * 44, ik = `#${kind}[${i + 1}]`, tk = `staticText("Row ${i}")`;
    elements.push(el(ik, 'image', '', R(16, y, 20, 20)), el(tk, 'staticText', `Row ${i}`, R(36 + g, y, 80, 20)));
    icons.push({key: ik, text: '', rect: R(16, y, 20, 20), ignore: []});
    texts.push(text(tk, `Row ${i}`, [R(36 + g, y + 2, 80, 16)]));
  });
  return {elements, icons, texts};
};

test('inconsistent-pair-gap: an icon → label gap that differs from the rest, on one screen and across screens', () => {
  const one = analyzeIOS(sweepOf(pairRows([8, 8, 8, 14]))).findings.filter((f) => f.rule === 'inconsistent-pair-gap');
  assert.equal(one.length, 1);
  assert.equal(one[0].elements[1].key, 'staticText("Row 3")');
  assert.equal(one[0].measured.usualGap, 8);
  assert.equal(one[0].group.name, 'icon → text');
  assert.equal(one[0].skill.name, 'responsivelint-fix-spacing');
  // Within 1 pt is the same gap.
  assert.equal(analyzeIOS(sweepOf(pairRows([8, 8.5, 9, 8]))).findings.filter((f) => f.rule === 'inconsistent-pair-gap').length, 0);
  // Across screens: Settings uses 8 everywhere, Profile uses 12 everywhere; the minority screen is flagged.
  const all = [...sweepOf(pairRows([8, 8, 8]), {screen: 'Settings'}), ...sweepOf(pairRows([12, 12]), {screen: 'Profile'})];
  const across = analyzeIOS(all).findings.filter((f) => f.rule === 'inconsistent-pair-gap');
  assert.deepEqual(across.map((f) => f.states[0]), ['Profile · start', 'Profile · start'].slice(0, across.length));
  assert.ok(across.length >= 1 && across.every((f) => /on 2 screens/.test(f.measured.usedBy)));
});

test('tap-padding-in-layout: a 44 pt hit area that pushes its neighbours away, but not one that overlaps them', () => {
  const row = (pitch) => () => {
    const elements = [], icons = [];
    ['A', 'B', 'C'].forEach((n, i) => {
      const x = 16 + i * pitch, k = `button("${n}")`;
      elements.push(el(k, 'button', n, R(x, 100, 44, 44)));
      icons.push({key: k, text: n, rect: R(x, 100, 44, 44), box: R(x + 12, 112, 20, 20), boxKind: 'ink', ignore: []});
    });
    return {elements, icons};
  };
  const pushed = analyzeIOS(sweepOf(row(52))).findings.filter((f) => f.rule === 'tap-padding-in-layout');
  assert.equal(pushed.length, 1, 'one finding for the row');
  assert.equal(pushed[0].measured.declaredGap, 8);
  assert.equal(pushed[0].measured.visibleGap, 32);
  assert.match(pushed[0].tries[0], /contentShape/);
  // Hit areas that overlap the gaps (glyphs 28 apart, frames overlapping) change nothing in the layout.
  assert.equal(analyzeIOS(sweepOf(row(28))).findings.filter((f) => f.rule === 'tap-padding-in-layout').length, 0);
});

test('text-overlap: an editable textView and the placeholder it announces are one string, drawn once', () => {
  const field = text('textView("Reply")', 'Reply', [R(16, 400, 300, 22)], {role: 'textView'});
  const placeholder = text('staticText("Reply")', 'Reply', [R(18, 401, 60, 20)]);
  assert.equal(pointFindings({width: 390, texts: [field, placeholder]}).findings.filter((f) => f.rule === 'text-overlap').length, 0);
  // Different strings over a field, or two static texts with one string, still overlap.
  const other = text('staticText("Draft saved")', 'Draft saved', [R(18, 401, 90, 20)]);
  assert.equal(pointFindings({width: 390, texts: [field, other]}).findings.filter((f) => f.rule === 'text-overlap').length, 1);
  const twin = text('staticText("Reply")[2]', 'Reply', [R(16, 400, 300, 22)]);
  assert.equal(pointFindings({width: 390, texts: [twin, placeholder]}).findings.filter((f) => f.rule === 'text-overlap').length, 1);
});

test('in-app capture compiles only in Debug: no private library, launch argument or capture code outside a DEBUG region', async () => {
  const {readFileSync} = await import('node:fs');
  const risky = /dlopen|libAccessibility|_AXS|ProcessInfo|RL_CAPTURE|RL_HOST|RL_CONTENT_SIZE|HostContainer|UIGraphicsImageRenderer/;
  for (const file of ['ios/Sources/ResponsiveLintHost/SelfCapture.swift', 'ios/Sources/ResponsiveLintHost/ResponsiveLintHost.swift']) {
    const stack = [];
    readFileSync(new URL('../' + file, import.meta.url), 'utf8').split('\n').forEach((line, n) => {
      const t = line.trim();
      if (t.startsWith('#if ')) stack.push(t.slice(4));
      else if (t.startsWith('#elseif ')) stack[stack.length - 1] = '!(' + stack[stack.length - 1] + ') && ' + t.slice(8);
      else if (t === '#else') stack[stack.length - 1] = '!(' + stack[stack.length - 1] + ')';
      else if (t === '#endif') stack.pop();
      else if (risky.test(t) && !t.startsWith('//') && !t.startsWith('///')) {
        // The innermost condition must require DEBUG: not an #else or #elseif of one that did.
        const cond = stack.at(-1) || '';
        const active = cond.startsWith('!(') ? '' : cond;
        assert.ok(/\bDEBUG\b/.test(active) && !/!\s*DEBUG/.test(active), `${file}:${n + 1} is compiled without DEBUG (${cond || 'no condition'}): ${t}`);
      }
    });
    assert.equal(stack.length, 0, file + ': unbalanced #if');
  }
});

test('contrast uses the worst raw reading, including beyond the evidence limit', () => {
  const reading = (width, ratio) => snap(width, 800, () => ({
    screenshot: width + '.png', texts: [text('t', 'Caption', [R(10, 30, 60, 16)], {contrast: {ratio}})],
  }));
  const contrast = (snaps) => analyzeIOS(snaps, {only: ['low-contrast']}).findings[0];
  const snaps = [...Array.from({length: 55}, (_, i) => reading(320 + i, 4)), reading(500, 2.999)];
  for (const order of [snaps, [...snaps].reverse()]) {
    const f = contrast(order);
    assert.equal(f.severity, 'error');
    assert.equal(f.measured.ratio, 2.999);
    assert.equal(f.evidence.screenshot, '500.png');
    assert.deepEqual(f.contentSizes, ['default']);
  }
  assert.equal(contrast([reading(320, 4.48)]).severity, 'warning');
  assert.equal(contrast([reading(320, 4.5)]), undefined);
});

test('same-sized device and simulated captures keep separate evidence and baselines', () => {
  const render = (simulated, big, broken) => snap(390, 844, () => ({
    host: {simulated, scale: simulated ? 1 : null}, screenshot: (simulated ? 'sim' : 'device') + '.png',
    clips: broken ? [{key: 't', text: 'Title', rect: R(0, 0, 20, 20), cut: true, clipsY: true}] : [],
  }), {contentSize: big ? 'accessibilityLarge' : 'default'});
  const report = analyzeIOS([render(false, false, true), render(true, false, false), render(true, true, true)]);
  assert.deepEqual(report.sizes, ['390 × 844 (device)', '390 × 844 (simulated)']);
  assert.equal(report.findings.find((f) => f.rule === 'clipped-text').evidence.screenshot, 'device.png');
  assert.equal(report.findings.find((f) => f.rule === 'larger-text').evidence.screenshot, 'sim.png');
  const both = analyzeIOS([render(false, false, true), render(true, false, true)]).findings[0];
  assert.deepEqual(both.instances.map((i) => i.capture), ['device', 'simulated']);
});

test('iOS markers suppress overflow, sweep and final Dynamic Type rules', () => {
  const marked = ['larger-text', 'page-overflow', 'width-outlier'];
  const snapshots = sweepOf((w) => ({
    texts: [text('t', 'Plan the week and review your goals', w === 390
      ? Array.from({length: 6}, (_, i) => R(16, 16 + i * 20, 60, 20)) : [R(16, 16, 300, 20)], {ignore: marked})],
    overflow: {pageWidth: w + 20, viewport: w, culprits: [{key: 't', right: w + 20}]},
  }));
  snapshots.push(snap(390, 844, () => ({clips: [{key: 't', text: 'Title', rect: R(0, 0, 20, 20),
    clipsX: true, cut: true, ignore: marked}]}), {contentSize: 'accessibilityLarge'}));
  assert.deepEqual(analyzeIOS(snapshots, {only: marked}).findings, []);
  marked.length = 0;
  assert.deepEqual(analyzeIOS(snapshots, {only: ['larger-text', 'page-overflow', 'width-outlier']}).findings.map((f) => f.rule).sort(),
    ['larger-text', 'page-overflow', 'width-outlier']);
});
