// Draws a result as a page that stands on its own: no scripts to load, no fonts to fetch, nothing sent anywhere.
import { GRADES, FOLLOW, LOOSE, NOTHING, kindOf, covered, many, questions, verdictOn, split, letGo } from './words.js';
import { CARDS, PAGE } from './style.js';

export { CARDS };

const FIGURE = /^[\s$€£₹(-]*[\d.,]+[\s%)xX]*$/;
const LONG_TABLE = 14; // a table with more rows shows the first and the last ones, and unfolds the rest

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const each = (list, draw) => (list ?? []).map(draw).join('');
const folded = (summary, body) => `<details class="small"><summary>${summary}</summary>${body}</details>`;
const section = (title, body, note = '') => {
  if (!body) return '';
  return `<section><h2>${title}</h2>${note && `<p class="kind">${note}</p>`}${body}</section>`;
};

/** A quotation, or a part of it, with its marks. The two sides of a contradiction get two colours. */
function marked(e, from = 0, to = e.quote.length) {
  let out = '';
  let at = from;
  for (const [a, b, i = 0] of [...(e.mark ?? [])].sort((x, y) => x[0] - y[0])) {
    if (a < at || b > to) continue;
    out += `${esc(e.quote.slice(at, a))}<mark class="t${i}">${esc(e.quote.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(e.quote.slice(at, to));
}

// ---- exhibits: passages as quotations, rows as the table they come from
const isRow = (e) =>
  /, row \d+$|^row \d+$|table row \d+$/.test(e.at) ||
  (/^line \d+$/.test(e.at) && e.quote.includes(' | '));
const rowNumber = (e) => +/(\d+)$/.exec(e.at)[1];
const tableOf = (e) => e.at.replace(/,? ?(?:table )?row \d+$|^line \d+$/, '');

/** Where each cell of a row begins and ends in its quotation. */
function cellsOf(e) {
  let at = 0;
  return e.quote.split(' | ').map((text) => {
    const from = at;
    at += text.length + ' | '.length;
    return [from, from + text.length];
  });
}

/** Several rows of one table, in the order of the page. The first exhibit is the row with the doubtful result. */
function rowsOf(list) {
  const rows = [...list].sort((a, b) => rowNumber(a) - rowNumber(b));
  const cells = rows.map(cellsOf);
  const wide = Math.max(...cells.map((c) => c.length));
  const cell = (e, [a, b]) => {
    const figure = FIGURE.test(e.quote.slice(a, b)) ? ' class="n"' : '';
    return `<td${figure}>${marked(e, a, b)}</td>`;
  };
  const lines = rows.map((e, i) => {
    const result = e === list[0] && list.length > 1 ? ' class="result"' : '';
    const empty = '<td></td>'.repeat(wide - cells[i].length);
    return `<tr${result}><th>${esc(rowNumber(e))}</th>${each(cells[i], (c) => cell(e, c))}${empty}</tr>`;
  });
  const table = (part) => `<table>${part.join('')}</table>`;
  if (lines.length <= LONG_TABLE) return `<div class="grid">${table(lines)}</div>`;
  const middle = lines.slice(5, -4);
  return `<div class="grid">${table(lines.slice(0, 5))}
<details class="rows"><summary>${many(middle.length, 'more line')}</summary>${table(middle)}</details>
${table(lines.slice(-4))}</div>`;
}

export function exhibitsOf(d) {
  const groups = [];
  for (const e of d.exhibits) {
    const key = isRow(e) ? `${e.file}|${e.at.replace(/\d+$/, '')}` : null;
    const group = key && groups.find((g) => g.key === key);
    if (group) group.list.push(e);
    else groups.push({ key, list: [e] });
  }
  return each(groups, ({ key, list }) => {
    const [e] = list;
    return `<figure class="exhibit">
<figcaption data-file="${esc(e.file)}" data-at="${esc(e.at)}"><b>${esc(e.file)}</b> ${esc(key ? tableOf(e) : e.at)}</figcaption>
${key ? rowsOf(list) : `<blockquote>${marked(e)}</blockquote>`}
</figure>`;
  });
}

// ---- one doubt
export function doubtHtml(d, i) {
  const grade = GRADES[d.grade];
  const line = (label, text) => (text ? `<div class="line"><dt>${label}</dt><dd>${esc(text)}</dd></div>` : '');
  const others = d.also?.length ? `Raised in other words: ${d.also.map((x) => x.title).join('; ')}.` : '';
  return `<article class="doubt g-${d.grade}" id="${esc(d.id ?? `d${i}`)}" data-grade="${d.grade}">
<header>
<span class="no">${i + 1}</span><h3>${esc(d.title)}</h3>
<p class="tags"><span class="grade" title="${esc(grade.note)}">${grade.label}</span> <span class="kind">${esc(kindOf(d))}</span></p>
</header>
<div class="exhibits">${exhibitsOf(d)}</div>
${d.grade !== 'argued' && d.shown ? `<p class="working">${esc(d.shown)}</p>` : ''}
<dl>
${line('Assumes', d.premise)}
${line('Note', [d.hint, d.note, others].filter(Boolean).join(' '))}
${line('Matters', d.matters)}
${line('Ask', d.ask)}
</dl>
</article>`;
}

// ---- the parts of a report, in their order
export function opening(r) {
  const c = covered(r);
  const n = r.doubts.length;
  const all = [...r.doubts, ...(r.draft?.doubts ?? [])];
  const grades = Object.entries(GRADES).filter(([g]) => all.some((x) => x.grade === g));
  const papers = r.checked.files === 1 ? 'this document' : 'these documents';
  const count = r.draft
    ? esc(verdictOn(r.draft))
    : `<b>${n}</b> ${n === 1 ? 'doubt' : 'doubts'} to settle before anyone relies on ${papers}`;
  const read = [`Read ${c.read}.`, c.fine.length && `Checked and in order: ${c.fine.join(', ')}.`, c.gap];
  return `<section class="sum">
<p class="count">${count}</p>
<p>${esc(read.filter(Boolean).join(' '))}</p>
<ul class="legend">
${each(grades, ([g, x]) => `<li class="g-${g}"><span class="grade">${x.label}</span> ${esc(x.note)}</li>`)}
</ul>
</section>`;
}

/** What the draft does with each doubt in its sources, with its own words as the proof. */
function followed(list) {
  if (!list?.length) return '';
  const row = (f) => `<tr class="f-${f.verdict}"><td><a href="#${esc(f.id)}">${esc(f.title)}</a></td>
<td><b>${FOLLOW[f.verdict]}</b>${f.quote ? `<br><q>${esc(f.quote)}</q>` : ''}</td></tr>`;
  return `<div class="grid"><table class="follow">
<tr><td>Doubt in the documents</td><td>What the draft does with it</td></tr>
${each(list, row)}
</table></div>`;
}

const draftOf = (d) => {
  const found = followed(d.follow) + each(d.doubts, doubtHtml);
  return section(esc(d.name), found || '<p>Every quotation and sum in the draft checks out.</p>');
};

const paper = (d) =>
  folded(
    `${esc(d.title)} <span>${esc(d.exhibits[0]?.file ?? d.proof.file)}</span>`,
    `<p class="working">${esc(d.shown)}</p>${exhibitsOf(d)}<p>${esc(d.ask)}</p>`
  );

const letGoOf = (list) => {
  if (!list.length) return '';
  const item = (x) => `<li>${esc(x.line)} <span>${esc(x.file)}, ${esc(x.at)}</span></li>`;
  const count = esc(many(list.length, 'difference'));
  return folded(`${count} with a harmless explanation`, `<ul class="gone">${each(list.slice(0, 200), item)}</ul>`);
};

const settledOf = (d) => {
  const by = d.explained;
  const where = `<p>Settled by ${esc(by.file)}, ${esc(by.at)}:</p>`;
  return folded(esc(d.title), `${exhibitsOf(d)}${where}<blockquote>${esc(by.quote)}</blockquote>`);
};

/** All that follows the opening: the draft, the doubts, the state of the papers. */
export function partsOf(r) {
  const { firm, loose } = split(r.doubts);
  const none = r.doubts.length ? 'None that stands without a closer look.' : NOTHING;
  const asked = each(questions(r.doubts), (q) => `<li>${esc(q.replace(/^\d+\. /, ''))}</li>`);
  return [
    r.draft && draftOf(r.draft),
    section(r.draft ? 'Doubts in the documents' : 'Doubts', each(firm, doubtHtml) || `<p>${none}</p>`),
    section('Worth a look', each(loose, (d, i) => doubtHtml(d, firm.length + i)), LOOSE),
    section('State of the papers', each(r.housekeeping, paper)),
    section('Questions to send', asked && `<ol class="ask">${asked}</ol>`),
    section('Seen and let go', letGoOf(letGo(r))),
    section('Raised, then settled by the documents themselves', each(r.explained, settledOf))
  ].filter(Boolean).join('\n');
}

/** The day it is where the reader is, with the month as a word, so that nobody takes it for the day. */
export const today = (now = new Date()) =>
  now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function html(r, { title = 'Reasonable Doubt report', date = '' } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${PAGE}${CARDS}</style>
</head>
<body>
<header class="cover"><h1>Reasonable <mark>Doubt</mark></h1>${date && `<p>${esc(date)}</p>`}</header>
<main>
${opening(r)}
${partsOf(r)}
<footer><p>This is a check, not legal advice. It says what does not fit. It does not say that everything else is right.</p></footer>
</main>
</body>
</html>`;
}
