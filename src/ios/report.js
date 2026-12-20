// Reporters for iOS: the terminal list and a self-contained HTML page that shows each finding on its render,
// with the element outlined. The same layout as the Android report.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {typeLabel} from './analyze.js';

const tty = process.stdout.isTTY;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = c(31), yellow = c(33), dim = c(2), bold = c(1);

const fmt = (o) => Object.entries(o).filter(([k]) => k !== 'how').map(([k, v]) => `${k} ${v}`).join(', ');
export const where = (f) => [
  f.sizes?.length ? f.sizes.join(', ') : f.widths.join(', ') + ' pt',
  f.contentSizes ? 'Dynamic Type ' + f.contentSizes.join(', ') : '',
  f.themes?.length > 1 || f.themes?.[0] === 'dark' ? f.themes.join(' and ') : '',
  f.states.join(' · '),
].filter(Boolean).join(' · ');

const head = (r) => `ResponsiveLint · iOS${r.device ? ' · ' + r.device : ''} · ${r.states.length} state${r.states.length === 1 ? '' : 's'} · ${r.renders} renders · ` +
  `${r.sizes.join(', ')} · Dynamic Type ${r.contentSizes.map(typeLabel).join(' and ')}${r.hosted ? '' : ' · device size only (ResponsiveLintHost not linked)'}`;

export function iosTerminalReport(r) {
  const out = [bold(head(r)), ''];
  for (const f of r.findings) {
    const mark = f.severity === 'error' ? red('✖') : f.severity === 'warning' ? yellow('▲') : dim('·');
    out.push(`${mark} ${bold(f.rule)}  ${f.title}  ${dim(f.confidence + ' confidence')}`);
    f.elements.slice(0, 2).forEach((e, i) => out.push(`  ${dim(i ? 'and      ' : 'element  ')} ${e.text ? `"${e.text}"  ` : ''}${dim(e.key)}`));
    if (f.group) out.push(`  ${dim('group')}     ${f.group.name}`);
    if (f.variant) out.push(`  ${dim('with')}      ${f.variant.label} · ${f.underlying}`);
    if (f.repeated) out.push(`  ${dim('repeated')}  ${f.repeated} items like it`);
    out.push(`  ${dim('where')}     ${where(f)}`);
    if (f.measured) out.push(`  ${dim('measured')}  ${fmt(f.measured)}`);
    out.push(`  ${dim('why')}       ${f.why}`);
    f.tries.forEach((t, i) => out.push(`${i ? '            ' : '  ' + dim('try') + '       '}${i + 1}. ${t}`));
    out.push(`  ${dim('skill')}     ${f.skill.name}  ${dim(f.skill.file)}`);
    if (f.evidence?.screenshot) out.push(`  ${dim('render')}    ${f.evidence.screenshot}`);
    out.push(`  ${dim('silence')}   ${f.suppress}`, '');
  }
  const n = (s) => r.findings.filter((f) => f.severity === s).length;
  out.push(bold(`${n('error')} errors, ${n('warning')} warnings, ${n('info')} notes`));
  return out.join('\n');
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));

/** dir is the snapshot folder, so renders can be embedded. */
export async function iosHtmlReport(r, dir) {
  const cards = [];
  for (const f of r.findings) {
    const e = f.evidence;
    let shot = '';
    if (e?.screenshot) {
      try {
        const png = (await readFile(join(dir, e.screenshot))).toString('base64');
        const w = e.window?.width || e.width, h = e.window?.height || e.height;
        const rr = e.rect;
        const box = rr ? `<i class="hl ${f.severity}" style="left:${(rr.left / w) * 100}%;top:${(rr.top / h) * 100}%;width:${((rr.right - rr.left) / w) * 100}%;height:${((rr.bottom - rr.top) / h) * 100}%"></i>` : '';
        shot = `<figure><div class="shot"><img src="data:image/png;base64,${png}" alt="">${box}</div><figcaption>${esc(e.device || e.width + ' pt')} · Dynamic Type ${esc(typeLabel(e.contentSize))} · ${esc(e.theme)}</figcaption></figure>`;
      } catch { /* no render */ }
    }
    cards.push(`<article class="card ${f.severity}">
      <div class="text"><header><span class="sev ${f.severity}">${f.severity}</span><b>${esc(f.title)}</b><code>${f.rule}</code></header>
      <dl><dt>Element</dt><dd>${f.elements.slice(0, 2).map((x) => `${x.text ? `“${esc(x.text)}” ` : ''}<code>${esc(x.key)}</code>`).join('<br>')}</dd>
      ${f.group ? `<dt>Group</dt><dd>${esc(f.group.name)}</dd>` : ''}
      ${f.variant ? `<dt>With</dt><dd>${esc(f.variant.label)} · <code>${esc(f.underlying)}</code></dd>` : ''}
      ${f.repeated ? `<dt>Repeated</dt><dd>${f.repeated} items like it</dd>` : ''}
      <dt>Where</dt><dd>${esc(where(f))}</dd>
      ${f.measured ? `<dt>Measured</dt><dd>${esc(fmt(f.measured))}</dd>` : ''}
      <dt>Why</dt><dd>${esc(f.why)}</dd><dt>Try</dt><dd><ol>${f.tries.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></dd>
      <dt>Skill</dt><dd><a href="${esc(f.skill.url)}">${esc(f.skill.name)}</a></dd>
      <dt>Silence</dt><dd><code>${esc(f.suppress)}</code></dd></dl></div>${shot}</article>`);
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ResponsiveLint · iOS</title><style>
:root{--bg:hsla(220,20%,97%,1);--card:hsla(0,0%,100%,1);--fg:hsla(222,22%,15%,1);--muted:hsla(220,10%,45%,1);--line:hsla(220,15%,88%,1);
--error:hsla(358,75%,59%,1);--warning:hsla(38,92%,50%,1);--info:hsla(220,9%,46%,1);--link:hsla(220,70%,50%,1)}
@media (prefers-color-scheme:dark){:root{--bg:hsla(222,18%,10%,1);--card:hsla(222,16%,14%,1);--fg:hsla(0,0%,94%,1);--muted:hsla(220,10%,65%,1);--line:hsla(220,12%,24%,1);--link:hsla(220,80%,70%,1)}}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,-apple-system,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px}h1{font-size:20px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 20px}
a{color:var(--link);text-decoration:none}
.card{display:flex;gap:20px;background:var(--card);border:1px solid var(--line);border-left:4px solid var(--info);border-radius:10px;padding:16px;margin:0 0 14px}
.card.error{border-left-color:var(--error)}.card.warning{border-left-color:var(--warning)}.text{flex:1;min-width:0}
header{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.sev{font-size:12px;text-transform:uppercase;color:var(--muted)}.sev.error{color:var(--error)}.sev.warning{color:var(--warning)}
code{font-size:12px;color:var(--muted);overflow-wrap:anywhere}dl{display:grid;grid-template-columns:80px 1fr;gap:4px 12px;margin:12px 0 0}dt{color:var(--muted)}dd{margin:0}ol{margin:0;padding-left:18px}
figure{margin:0;flex:0 0 220px}.shot{position:relative;border:1px solid var(--line);border-radius:6px;overflow:hidden;max-height:460px;overflow-y:auto}
.shot img{display:block;width:100%}.hl{position:absolute;border:2px solid var(--error);border-radius:3px;box-shadow:0 0 0 2px hsla(0,0%,100%,.8)}.hl.warning{border-color:var(--warning)}.hl.info{border-color:var(--info)}
figcaption{color:var(--muted);font-size:12px;margin-top:4px}
@media (max-width:700px){.card{flex-direction:column}figure{flex-basis:auto}dl{grid-template-columns:1fr}}
</style></head><body><main><h1>ResponsiveLint · iOS</h1>
<p class="sub">${esc(head(r).replace('ResponsiveLint · iOS · ', ''))} · ${r.findings.length} findings</p>
${cards.join('\n') || '<p>No findings.</p>'}</main></body></html>`;
}
