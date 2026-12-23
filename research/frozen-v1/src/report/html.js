// Draws a result as a page that stands on its own: no scripts to load, no fonts to fetch, nothing sent anywhere.
import { GRADES, kindOf, covered, questions, verdictOn } from './words.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function marked(e, from = 0, to = e.quote.length) { // the two sides of a contradiction get two colours
  let out = '', at = from;
  for (const [a, b, i = 0] of [...(e.mark ?? [])].sort((x, y) => x[0] - y[0])) {
    if (a < at || b > to) continue;
    out += `${esc(e.quote.slice(at, a))}<mark class="t${i}">${esc(e.quote.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(e.quote.slice(at, to));
}
const isRow = (e) => /, row \d+$|^row \d+$|table row \d+$/.test(e.at) || (/^line \d+$/.test(e.at) && e.quote.includes(' | '));
const rowNumber = (e) => +/(\d+)$/.exec(e.at)[1];

function rowsOf(list) { // several rows of one table are shown as that table, in page order
  const rows = [...list].sort((a, b) => rowNumber(a) - rowNumber(b)), split = rows.map((e) => { let at = 0; return e.quote.split(' | ').map((c) => { const from = at; at += c.length + 3; return [from, from + c.length]; }); }), wide = Math.max(...split.map((s) => s.length));
  const row = (e, i) => `<tr${list[0] === e && list.length > 1 ? ' class="result"' : ''}><th>${esc(rowNumber(e))}</th>${split[i].map(([a, b]) => `<td${/^[\s$€£₹(-]*[\d.,]+[\s%)xX]*$/.test(e.quote.slice(a, b)) ? ' class="n"' : ''}>${marked(e, a, b)}</td>`).join('')}${'<td></td>'.repeat(wide - split[i].length)}</tr>`;
  return `<div class="grid"><table>${rows.map((e, i) => row(e, i)).join('')}</table></div>`;
}

export function exhibitsOf(d) {
  const groups = [];
  for (const e of d.exhibits) { const key = isRow(e) ? `${e.file}|${e.at.replace(/\d+$/, '')}` : null, g = key && groups.find((x) => x.key === key); if (g) g.list.push(e); else groups.push({ key, list: [e] }); }
  return groups.map((g) => `<figure class="exhibit"><figcaption data-file="${esc(g.list[0].file)}" data-at="${esc(g.list[0].at)}"><b>${esc(g.list[0].file)}</b> ${esc(g.key ? g.list[0].at.replace(/,? ?(?:table )?row \d+$|^line \d+$/, '') : g.list[0].at)}</figcaption>${g.key ? rowsOf(g.list) : `<blockquote>${marked(g.list[0])}</blockquote>`}</figure>`).join('');
}

export function doubtHtml(d, i) {
  const line = (k, v) => (v ? `<div class="line"><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
  return `<article class="doubt g-${d.grade}" id="${esc(d.id ?? `d${i}`)}" data-grade="${d.grade}">
<header><span class="no">${i + 1}</span><h3>${esc(d.title)}</h3><p class="tags"><span class="grade" title="${esc(GRADES[d.grade].note)}">${GRADES[d.grade].label}</span> <span class="kind">${esc(kindOf(d))}</span></p></header>
<div class="exhibits">${exhibitsOf(d)}</div>
${d.grade !== 'argued' && d.shown ? `<p class="working">${esc(d.shown)}</p>` : ''}
<dl>${line('Assumes', d.premise)}${line('Note', [d.hint, d.note, d.also?.length ? `Raised in other words: ${d.also.map((x) => x.title).join('; ')}.` : ''].filter(Boolean).join(' '))}${line('Matters', d.matters)}${line('Ask', d.ask)}</dl></article>`;
}

const FOLLOW = { raised: 'Raised it', repeated: 'Repeated it as fact', touched: 'Touched the subject, gave no warning', silent: 'Said nothing', unsure: 'Not clear' };
export function bodyHtml(r) {
  const c = covered(r), n = r.doubts.length, d = r.draft, grades = Object.entries(GRADES).filter(([g]) => [...r.doubts, ...(d?.doubts ?? [])].some((x) => x.grade === g));
  return `<section class="sum">${d ? `<p class="count">${esc(verdictOn(d))}</p>` : `<p class="count"><b>${n}</b> ${n === 1 ? 'doubt' : 'doubts'} to settle before anyone relies on ${r.checked.files === 1 ? 'this document' : 'these documents'}</p>`}
<p>Read ${esc(c.read)}.${c.fine.length ? ` Checked and in order: ${esc(c.fine.join(', '))}.` : ''}</p>
<ul class="legend">${grades.map(([g, x]) => `<li class="g-${g}"><span class="grade">${x.label}</span> ${esc(x.note)}</li>`).join('')}</ul></section>
${d ? `<section><h2>${esc(d.name)}</h2>${d.follow?.length ? `<div class="grid"><table class="follow"><tr><td>Doubt in the documents</td><td>What the draft does with it</td></tr>${d.follow.map((f) => `<tr class="f-${f.verdict}"><td><a href="#${esc(f.id)}">${esc(f.title)}</a></td><td><b>${FOLLOW[f.verdict]}</b>${f.quote ? `<br><q>${esc(f.quote)}</q>` : ''}</td></tr>`).join('')}</table></div>` : ''}${d.doubts.map(doubtHtml).join('')}${d.doubts.length + (d.follow?.length ?? 0) ? '' : '<p>Every quotation and sum in the draft checks out.</p>'}</section>` : ''}
<section><h2>${d ? 'Doubts in the documents' : 'Doubts'}</h2>${n ? r.doubts.map(doubtHtml).join('') : '<p>These checks found nothing. That does not mean everything is right.</p>'}</section>
${r.housekeeping?.length ? `<section><h2>State of the papers</h2>${r.housekeeping.map((x) => `<details class="small"><summary>${esc(x.title)} <span>${esc(x.exhibits[0]?.file ?? x.proof.file)}</span></summary><p class="working">${esc(x.shown)}</p>${exhibitsOf(x)}<p>${esc(x.ask)}</p></details>`).join('')}</section>` : ''}
${n ? `<section><h2>Questions to send</h2><ol class="ask">${questions(r.doubts).map((q) => `<li>${esc(q.replace(/^\d+\. /, ''))}</li>`).join('')}</ol></section>` : ''}
${r.explained?.length ? `<section><h2>Raised, then settled by the documents themselves</h2>${r.explained.map((x) => `<details class="small"><summary>${esc(x.title)}</summary>${exhibitsOf(x)}<p>Settled by ${esc(x.explained.file)}, ${esc(x.explained.at)}:</p><blockquote>${esc(x.explained.quote)}</blockquote></details>`).join('')}</section>` : ''}`;
}

/** The look of the doubts. The web page uses these rules too. */
export const CARDS = `
.count{font-size:clamp(1.35rem,3.6vw,2rem);line-height:1.2;letter-spacing:-.015em;margin:0 0 .75rem;max-width:30ch}.count b{font-size:1.5em;color:var(--deep);font-variant-numeric:tabular-nums}
.sum p{max-width:68ch;margin:0 0 .5rem}.legend{list-style:none;padding:0;margin:1.1rem 0 0;display:grid;gap:.45rem;font-size:.9rem;color:var(--soft)}.legend li{display:grid;grid-template-columns:6.2rem 1fr;gap:.75rem;align-items:baseline}
.grade{display:inline-block;font-size:.78rem;font-weight:650;padding:.1rem .5rem;border-radius:3px;border:1.5px solid var(--ink);color:var(--ink);white-space:nowrap;justify-self:start}.g-proved .grade{background:var(--ink);color:var(--card)}.g-argued .grade{border-style:dashed;border-color:var(--soft);color:var(--soft)}
.doubt{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:1.1rem 1.25rem 1.2rem;margin:0 0 1rem;scroll-margin-top:1rem}
.doubt header{display:grid;grid-template-columns:auto 1fr;column-gap:.85rem;align-items:baseline}.doubt h3{font-size:1.1rem;font-weight:650;line-height:1.3;margin:0}.no{font-variant-numeric:tabular-nums;color:var(--soft);font-weight:600;min-width:1.2rem}.tags{grid-column:2;margin:.45rem 0 0;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap}.kind{font-size:.85rem;color:var(--soft)}
.exhibits{display:grid;gap:.75rem;margin:1rem 0 .85rem}.exhibit{margin:0;min-width:0}.exhibit figcaption{font-size:.8rem;color:var(--soft);margin-bottom:.3rem;overflow-wrap:anywhere}.exhibit b{color:var(--ink);font-weight:600}
.doubt blockquote,.small blockquote{margin:0;font:1.02rem/1.6 var(--serif);background:var(--bg);border-radius:4px;padding:.65rem .85rem;overflow-wrap:anywhere}
.exhibit mark{background:var(--y);color:#14201b;border-radius:2px;padding:.05em .15em;margin:0 -.05em}.exhibit mark.t1{background:var(--r)}.exhibit mark.t2{background:var(--b)}
.grid{overflow-x:auto;border:1px solid var(--line);border-radius:4px}.grid table{border-collapse:collapse;width:100%;font-size:.86rem;font-variant-numeric:tabular-nums}.grid td,.grid th{padding:.38rem .6rem;border-top:1px solid var(--line);text-align:left;vertical-align:top;max-width:22rem}.grid tr:first-child>*{border-top:0}.grid th{color:var(--soft);font-weight:400;width:2.5rem;background:var(--bg)}.grid td.n{text-align:right;white-space:nowrap}.grid tr.result td{font-weight:650}
.working{font:.9rem/1.5 var(--mono);margin:0 0 .85rem;overflow-wrap:anywhere}.doubt dl{margin:0;display:grid;gap:.35rem}.line{display:grid;grid-template-columns:4.5rem 1fr;gap:.75rem}.line dt{color:var(--soft);font-size:.88rem}.line dd{margin:0;max-width:68ch}.line:last-child dd{font-weight:600}
.small{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:.65rem .9rem;margin-bottom:.5rem}.small summary{cursor:pointer}.small summary span{color:var(--soft);font-size:.85rem}.small[open] summary{margin-bottom:.75rem}
.ask li{margin-bottom:.6rem;max-width:72ch}.grid .follow td{max-width:none;padding:.6rem .75rem}.grid .follow tr:first-child td{color:var(--soft)}.follow a{color:inherit;font-weight:600;text-decoration:none}.follow a:hover{text-decoration:underline}.follow q{color:var(--soft);font:.95rem/1.5 var(--serif)}.grid:has(.follow){background:var(--card);margin-bottom:1rem}.f-repeated b{color:#b3341d}.f-raised b{color:var(--deep)}
@media (prefers-color-scheme:dark){.f-repeated b{color:#f39482}}
@media (max-width:34rem){.doubt{padding:.9rem .85rem}.line{grid-template-columns:1fr;gap:0}.legend li{grid-template-columns:1fr;gap:.2rem}}
@media print{.doubt{break-inside:avoid}}`;

const PAGE = `
:root{color-scheme:light dark;--bg:#e9eeec;--card:#fbfdfc;--ink:#14201b;--soft:#52625a;--line:#c9d4ce;--deep:#0c5840;--y:#ffe15c;--r:#ffab9b;--b:#c4e0ff;--sans:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;--serif:Charter,"Bitstream Charter","Sitka Text",Cambria,Georgia,serif;--mono:ui-monospace,"Cascadia Mono","SF Mono",Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{--bg:#0e1512;--card:#16201b;--ink:#e4ede8;--soft:#9db0a6;--line:#2b3a33;--deep:#74d6b1;--y:#ecca3c;--r:#f39482;--b:#8fbcea}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 var(--sans)}main{max-width:60rem;margin:0 auto;padding:1.5rem 1rem 5rem}
h1,h2{line-height:1.25;text-wrap:balance;margin:0}h1{font-size:1.2rem;letter-spacing:-.01em}h1 mark{background:var(--y);color:#14201b;padding:.05em .2em;border-radius:2px}h2{font-size:1.2rem;margin:2.75rem 0 1rem}.sum{margin-top:1.5rem}
footer{margin-top:3rem;color:var(--soft);font-size:.88rem;max-width:68ch}a{color:var(--deep)}:focus-visible{outline:3px solid var(--deep);outline-offset:2px}@media print{body{background:#fff}}`;

export function html(r, { title = 'Reasonable Doubt report', date = '' } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${PAGE}${CARDS}</style></head><body><main><h1>Reasonable <mark>Doubt</mark></h1>${date ? `<p class="kind">${esc(date)}</p>` : ''}${bodyHtml(r)}<footer><p>This is a check, not legal advice. It says what does not fit. It does not say that everything else is right.</p></footer></main></body></html>`;
}
