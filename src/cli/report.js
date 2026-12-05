// Reporters. Every finding answers: what is wrong, where, why we think so, how sure we are, how to fix or silence it.

const tty = process.stdout.isTTY;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = c(31), yellow = c(33), dim = c(2), bold = c(1), cyan = c(36);

export const fmtBands = (bands) => bands.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ') + ' px';

export function terminalReport(r) {
  const out = [];
  const head = `ResponsiveLint · ${r.url} · ${r.widths.length} widths (${r.widths[0]}–${r.widths[r.widths.length - 1]} px) · ${r.states.length} state${r.states.length === 1 ? '' : 's'} · ${r.seconds}s`;
  out.push(bold(head));
  if (r.env?.is3D) out.push(cyan(`3D detected: ${r.env.frameworks.join(', ') || 'WebGL canvas'}${r.env.xr ? ' with WebXR' : ''}. The 3D rule pack is planned and not yet implemented, so the scene itself was not checked.`));
  if (r.states.length > 1) out.push(dim('States: ' + r.states.map((s) => s.label).join(' · ')));
  out.push('');
  for (const f of r.findings) {
    const mark = f.severity === 'error' ? red('✖') : f.severity === 'warning' ? yellow('▲') : dim('·');
    const el = f.elements[0] || {key: 'body', text: ''};
    out.push(`${mark} ${bold(f.rule)}  ${f.title}${f.everyWidth ? dim('  (at every width)') : ''}  ${dim(f.confidence + ' confidence')}`);
    out.push(`  ${dim('element')}   ${el.text ? `"${el.text}"  ` : ''}${dim(el.key)}`);
    if (f.elements[1]) out.push(`  ${dim('and')}       ${f.elements[1].text ? `"${f.elements[1].text}"  ` : ''}${dim(f.elements[1].key)}`);
    if (f.variant) out.push(`  ${dim('with')}      ${f.variant.label}${f.variant.amount && !f.variant.label.includes(f.variant.amount) ? ` (${f.variant.amount})` : ''} · ${f.underlying}`);
    if (f.repeated) out.push(`  ${dim('repeated')}  ${f.repeated} items like it: ${f.others.map((e) => e?.text).filter(Boolean).join(' · ').slice(0, 90)}`);
    out.push(`  ${dim('where')}     ${fmtBands(f.bands)}${f.states.length ? ` · ${f.states.join(' · ')}` : ''}`);
    if (f.measured) out.push(`  ${dim('measured')}  ${fmt(f.measured)}${f.expected ? `   ${dim('neighbours')} ${fmt(f.expected)}` : ''}`);
    out.push(`  ${dim('why')}       ${f.why}`);
    f.tries.forEach((t, i) => out.push(`${i ? '            ' : '  ' + dim('try') + '       '}${i + 1}. ${t}`));
    out.push(`  ${dim('skill')}     ${f.skill.name}  ${dim(f.skill.file)}`);
    out.push(`  ${dim('guide')}     ${dim(f.guide)}`);
    out.push(`  ${dim('silence')}   ${f.suppress}`);
    out.push('');
  }
  const n = (s) => r.findings.filter((f) => f.severity === s).length;
  const skills = new Map();
  for (const f of r.findings) skills.set(f.skill.name, [f.skill, (skills.get(f.skill.name)?.[1] || 0) + 1]);
  if (skills.size) {
    out.push(bold('To fix with an AI agent, load these skills (in the package and the repository):'));
    for (const [name, [sk, k]] of skills) out.push(`  ${name}  ${dim(`${k} finding${k === 1 ? '' : 's'} · ${sk.file}`)}`);
    out.push('');
  }
  out.push(bold(`${n('error')} errors, ${n('warning')} warnings, ${n('info')} notes`) + (r.pageErrors?.length ? dim(`  · the page logged ${r.pageErrors.length} error(s)`) : ''));
  return out.join('\n');
}

const fmt = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));

export function htmlReport(r) {
  const min = r.widths[0], max = r.widths[r.widths.length - 1];
  const pos = (w) => ((w - min) / Math.max(1, max - min)) * 100;
  const ruler = (f) => f.bands.map(([a, b]) => `<i class="band ${f.severity}" style="left:${pos(a)}%;width:max(3px,${pos(b) - pos(a)}%)" title="${a}–${b} px"></i>`).join('');
  const cards = r.findings.map((f) => `
    <article class="card ${f.severity}">
      <header><span class="sev">${f.severity}</span><b>${esc(f.title)}</b><code>${f.rule}</code><span class="conf">${f.confidence} confidence</span></header>
      <div class="ruler">${ruler(f)}</div>
      <dl>
        <dt>Element</dt><dd>${f.elements.map((e) => `${e.text ? `“${esc(e.text)}” ` : ''}<code>${esc(e.key)}</code>`).join('<br>')}</dd>
        ${f.variant ? `<dt>With</dt><dd>${esc(f.variant.label)}${f.variant.amount && !f.variant.label.includes(f.variant.amount) ? ` (${esc(f.variant.amount)})` : ''} · <code>${esc(f.underlying)}</code></dd>` : ''}
        ${f.repeated ? `<dt>Repeated</dt><dd>${f.repeated} items like it</dd>` : ''}
        <dt>Where</dt><dd>${esc(fmtBands(f.bands))}${f.states.length ? ' · ' + f.states.map(esc).join(' · ') : ''}</dd>
        ${f.measured ? `<dt>Measured</dt><dd>${esc(fmt(f.measured))}${f.expected ? ` <span class="muted">· neighbours ${esc(fmt(f.expected))}</span>` : ''}</dd>` : ''}
        <dt>Why</dt><dd>${esc(f.why)}</dd>
        <dt>Try</dt><dd><ol>${f.tries.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></dd>
        <dt>Skill</dt><dd><a href="${esc(f.skill.url)}">${esc(f.skill.name)}</a> · <a href="${esc(f.guide)}">rule guide</a></dd>
        <dt>Silence</dt><dd><code>${esc(f.suppress)}</code></dd>
      </dl>
      ${f.evidence?.length ? `<div class="shots">${f.evidence.map((e) => `<figure><img src="data:image/png;base64,${e.png}" alt=""><figcaption>${e.kind === 'bad' ? 'Problem' : 'Healthy'} at ${e.width} px</figcaption></figure>`).join('')}</div>` : ''}
    </article>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>ResponsiveLint report</title>
<style>a{color:hsla(220,70%,45%,1);text-decoration:none}dd ol{margin:0;padding-left:1.2em}
:root{--bg:hsla(60,20%,98%,1);--ink:hsla(220,15%,15%,1);--muted:hsla(220,8%,45%,1);--line:hsla(220,15%,88%,1);--err:hsla(358,75%,59%,1);--warn:hsla(36,90%,50%,1);--info:hsla(220,10%,60%,1);--card:hsla(0,0%,100%,1)}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 system-ui,-apple-system,sans-serif}
main{max-width:980px;margin:0 auto;padding:32px 20px}
h1{font-size:22px;margin:0 0 4px}.muted{color:var(--muted)}a{color:inherit;text-decoration:none}
.axis{display:flex;justify-content:space-between;color:var(--muted);font-size:11px;margin:18px 0 6px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:14px 0}
.card header{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.card header code{color:var(--muted)}
.sev{font-size:11px;text-transform:uppercase;letter-spacing:.08em;font-weight:700}.error .sev{color:var(--err)}.warning .sev{color:var(--warn)}.info .sev{color:var(--info)}
.conf{margin-left:auto;color:var(--muted);font-size:12px}
.ruler{position:relative;height:8px;background:hsla(150,40%,45%,.18);border-radius:4px;margin:12px 0}
.band{position:absolute;top:0;bottom:0;border-radius:4px}.band.error{background:var(--err)}.band.warning{background:var(--warn)}.band.info{background:var(--info)}
dl{display:grid;grid-template-columns:90px 1fr;gap:4px 14px;margin:0}dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}
.shots{display:flex;gap:12px;flex-wrap:wrap;margin-top:12px}figure{margin:0;max-width:100%}img{max-width:100%;border:1px solid var(--line);border-radius:6px;display:block}figcaption{color:var(--muted);font-size:12px}
</style>
<main>
<h1>ResponsiveLint report</h1>
<div class="muted">${esc(r.url)} · ${r.widths.length} widths · ${r.states.length} states · ${r.seconds}s · ${esc(r.startedAt)}</div>
${r.env?.is3D ? `<p class="muted">3D detected: ${esc(r.env.frameworks.join(', ') || 'WebGL canvas')}. The 3D rule pack is not implemented yet.</p>` : ''}
<p class="muted">States checked: ${r.states.map((s) => esc(s.label)).join(' · ')}</p>
<div class="axis"><span>${min} px</span><span>each bar: green where it is fine, coloured where the problem is</span><span>${max} px</span></div>
${cards || '<p>No problems found.</p>'}
</main>`;
}
