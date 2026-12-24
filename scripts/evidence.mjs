// Draws docs/evidence.html from research/evidence.json: every error of the test, the lines of the paper beside the
// words of the finished work.
import fs from 'node:fs/promises';
import path from 'node:path';
import { esc, exhibitsOf, CARDS } from '../src/report/html.js';
import { inline } from './build.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFile(path.join(root, p), 'utf8');
const TASKS = 'https://github.com/harveyai/harvey-labs/tree/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/';
const WORK = 'https://github.com/dl1683/irys-stateful-swarms/releases/tag/v2.0';
const PICTURE = 'https://reasonable-doubt-gules.vercel.app/media/evidence.png';
const SAID = { raised: 'Raised', repeated: 'Repeated as fact', silent: 'Said nothing' };
const AREAS = {
  'corporate-ma': 'Mergers and acquisitions',
  'bankruptcy-restructuring': 'Bankruptcy and restructuring',
  'environmental-esg': 'Environment',
  'emerging-companies-venture-capital': 'Venture capital',
  'employment-labor': 'Employment',
  'healthcare-life-sciences': 'Health care',
  'energy-natural-resources': 'Energy',
  'structured-finance-securitization': 'Structured finance',
  'trusts-estates-private-client': 'Estates and private clients',
  'arbitration-international-dispute-resolution': 'Arbitration',
  'litigation-dispute-resolution': 'Litigation',
  'international-trade-sanctions': 'Trade and sanctions',
  'antitrust-competition': 'Competition',
  'data-privacy-cybersecurity': 'Privacy and security',
  'white-collar-defense-investigations': 'Investigations',
  'funds-asset-management': 'Funds',
  'banking-finance': 'Banking'
};
// the clearest ones open the list, the rest follow in the order of the tests
const FIRST = ['3.60', '2.21', '4.36', '1.58', '3.10', '2.29', '4.9', '1.53', '4.34', '3.25'];
const rank = (x) => (FIRST.includes(x.id) ? FIRST.indexOf(x.id) : 99);
const all = JSON.parse(await read('research/evidence.json')).sort((a, b) => rank(a) - rank(b));
/** The tasks that IRYS's product was given again on 23 December 2026, by the number of their error. */
const live = JSON.parse(await read('research/live/results.json')).first;
const again = new Map(live.map((x) => [x.error, x]));
/**
 * What two more AI readers said about the finds and about the finished work, and Claude's answer where they disagree.
 */
const second = JSON.parse(await read('research/readers/answers.json'));
const READERS = { reader2: 'Nemotron 3 Ultra', reader3: 'Gemini 3.5 Flash-Lite' };
const rulings = JSON.parse(await read('research/readers/rulings.json'));
const ISSUE = 'https://github.com/SK8-infi/reasonable-doubt/issues/new?template=reading.yml';

// ---- the words of the finished work, with the figures marked
const FIGURE = /\d[\d,]*(?:\.\d+)?(?:\s*(?:million|billion|[MBK]\b))?/gi;
const SCALE = { m: 1e6, b: 1e9, k: 1e3 };
const value = (s) => {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(million|billion|[MBK]\b)?/i.exec(s);
  return m ? Number(m[1].replace(/,/g, '')) * (SCALE[(m[2] ?? '')[0]?.toLowerCase()] ?? 1) : NaN;
};
const near = (a, b) => Math.abs(a - b) <= 0.0011 * Math.abs(b);

/** The figures of the paper that the doubtful one rests on. */
const partsOf = (x) =>
  x.paper
    .flatMap(
      (p, i) =>
        i && !p.mark?.length
          ? [...p.quote.matchAll(FIGURE)].map((m) => m[0])
          : p.mark.filter((m) => m[2] !== 1).map(([a, b]) => p.quote.slice(a, b))
    )
    .map(value)
    .filter((v) => v > 31);

/** A quotation of the finished work: the doubtful figure in one colour, the figures it rests on in the other. */
function quoted(x, quote) {
  const wrong = value(/(?:says|say|, not|it says) \$?([\d.,]+\d(?: ?[MBK]\b)?)/.exec(x.title)?.[1] ?? '');
  const parts = partsOf(x);
  const hits = [];
  const day = /^(\w+) (\d+), (\d+) was not a (\w+)/.exec(x.title);
  if (day) {
    const m = new RegExp(`${day[4]},? (?:the )?${day[1]} ${day[2]},? ${day[3]}`).exec(quote);
    if (m) hits.push([m.index, m.index + m[0].length, 1]);
  }
  for (const m of quote.matchAll(FIGURE)) {
    const end = m.index + m[0].length;
    const inFileName = /[\p{L}\d]-$/u.test(quote.slice(0, m.index)) && /^[-\d]/.test(quote.slice(end));
    if (inFileName) continue;
    const v = value(m[0]);
    const from = quote[m.index - 1] === '$' ? m.index - 1 : m.index;
    // a table in millions says 39.0 where the finished work writes $39.0M
    if ((near(v, wrong) && v !== 2024 && v !== 2023) || near(v, wrong * 1e6)) hits.push([from, end, 1]);
    else if (parts.some((p) => Math.abs(p - v) < 1e-6 * v)) hits.push([from, end, 2]);
  }
  let out = '';
  let at = 0;
  for (const [a, b, c] of hits.sort((p, q) => p[0] - q[0])) {
    if (a < at) continue;
    out += `${esc(quote.slice(at, a))}<mark class="t${c}">${esc(quote.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(quote.slice(at));
}
const SIGNS = { times: '×', div: '÷', ge: '≥', le: '≤' };
/** What a formula in LaTeX says. */
const formula = (s) =>
  s.replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\{([^}]*)\}/g, '$1')
    .replace(/\\(times|div|ge|le)\b/g, (m, name) => SIGNS[name])
    .replace(/\\([$%])/g, '$1');
/** The text without the signs of Markdown and LaTeX. */
const plain = (s) =>
  s.replace(/\$\$?(?=[(\\])((?:[^$\\]|\\.)+)\$\$?/g, (m, inside) => formula(inside))
    .replace(/\*\*|\$\\|\\text\{([^}]*)\}|(?<=^|\s)\|(?=\s|$)/g, (m, t) => t ?? '')
    .replace(/\s+/g, ' ')
    .trim();

// ---- one error
/** What the two other readers said about one case: how many saw it, who disagrees with us, and what we corrected. */
function secondOn(part, id, ours) {
  const c = second[part].find((y) => y.id === id) ?? {};
  const ruling = rulings.find((y) => y.part === part && y.id === id);
  const seen = Object.keys(READERS).filter((r) => c[r]);
  const against = seen.filter((r) => c[r].answer !== ours);
  if (against.length && !ruling) throw new Error(`${part} ${id}: a reader disagrees, and rulings.json has no answer`);
  if (ruling && ruling.label !== ours)
    throw new Error(`${part} ${id}: "${ruling.label}" in rulings.json, "${ours}" here`);
  return { seen, against: against.map((r) => ({ name: READERS[r], ...c[r] })), ruling };
}
const TAKES = {
  raised: 'would say that it was raised',
  repeated: 'would say that it was repeated',
  silent: 'would say that it was not mentioned',
  trivial: 'finds it trivial',
  innocent: 'does not see a contradiction'
};
/** The objections with our answer, or what we corrected after them. */
function objections({ against, ruling }) {
  const said = against.map((a) => `<b>${a.name}</b> ${TAKES[a.answer]}: \u201c${esc(a.why)}\u201d<br>`).join('');
  if (ruling?.was)
    return `${said}<b>Corrected.</b> We first had it as \u201c${SAID[ruling.was].toLowerCase()}\u201d. ${esc(ruling.why)}`;
  return said && `${said}<b>Our answer:</b> ${esc(ruling.why)}`;
}
const area = (task) => {
  const s = task.split('/')[0];
  return AREAS[s] ?? s[0].toUpperCase() + s.slice(1).replace(/-/g, ' ');
};
/** Everything the other readers held against a case: the find itself, and what the finished work did with it. */
const objectionsTo = (x) =>
  [secondOn('finds', x.id, 'real'), secondOn('outcomes', x.id, x.outcome)].map(objections).filter(Boolean);
const flags = (x) =>
  [
    x.outcome,
    x.key && 'key',
    x.inside && 'inside',
    x.planted && 'planted',
    again.has(x.id) && 'today',
    objectionsTo(x).length && 'disputed'
  ].filter(Boolean);

/** Why it was sorted that way. The note is left out where it only repeats the words shown above it. */
function noteOf(x) {
  const bare = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  const why = x.why ?? '';
  const work = bare(x.work.map((w) => plain(w.quote)).join(' '));
  const repeats = why.startsWith('"') && why.endsWith('"') && work.includes(bare(why).slice(0, 45));
  return why && !repeats ? `<p class="note">${esc(why[0].toUpperCase() + why.slice(1))}</p>` : '';
}

const workOf = (x) => x.work.map((w) => `<figure class="exhibit">
<figcaption><b>${esc(w.doc)}</b> ${esc(w.at)}</figcaption>
<blockquote>${quoted(x, plain(w.quote))}</blockquote>
</figure>`).join('') || '<p class="nothing">It does not state the figure, and nobody tells the reader about it.</p>';

/** What IRYS's product said about the same error on 23 December 2026. */
function todayOf(x) {
  const t = again.get(x.id);
  if (!t) return '';
  const slip = t.own_slip ? ` <b>A slip of its own:</b> ${esc(t.own_slip)}` : '';
  const doubted = objections(secondOn('memos', String(t.n), t.today));
  return `<div class="today o-${t.today}">
<h3>The product of today, given the same papers</h3>
<p><b class="said">${SAID[t.today]}</b> ${esc(t.note)}${slip}</p>
${doubted && `<p class="readers">${doubted}</p>`}
</div>`;
}

/** A criterion of the answer key that relies on the doubtful figure. */
const keyOf = (k) => `<details class="small">
<summary>The answer key relies on it: ${esc(k.id)}, ${k.irys === 'pass' ? 'passed' : 'failed'}</summary>
<p>${esc(k.asks)}</p>
${k.judge ? `<p><b>The AI judge:</b> ${esc(k.judge)}</p>` : ''}
</details>`;

/** What the two other AI readers made of it, and a way to tell us that all of us are wrong. */
function readersOf(x) {
  const n = new Set([...secondOn('finds', x.id, 'real').seen, ...secondOn('outcomes', x.id, x.outcome).seen]).size;
  const agreed = ['', 'Another AI reader came to the same result.', 'Two other AI readers came to the same result.'][n];
  const name = `Round ${x.id.replace('.', ', no. ')}`;
  const link = `${ISSUE}&title=${encodeURIComponent(`Read differently: ${name}`)}&case=${encodeURIComponent(name)}`;
  return `<p class="readers">${objectionsTo(x).join('<br>') || agreed} <a href="${esc(link)}">Do you read it differently?</a></p>`;
}

function card(x) {
  const [round, no] = x.id.split('.');
  const task = x.task.split('/').slice(1).join(' / ').replace(/-/g, ' ');
  const working = x.shown && x.paper.length > 2 && x.shown.length < 420 ? `<p class="working">${esc(x.shown)}</p>` : '';
  return `<article class="case o-${x.outcome}" id="e${x.id}" data-is="${flags(x).join(' ')}">
<header>
<h2>${esc(x.title)}</h2>
<b class="stamp ${x.outcome}">${SAID[x.outcome]}</b>
<p>${esc(area(x.task))}: <a href="${TASKS}${esc(x.task)}">${esc(task)}</a> <a class="link-to" href="#e${x.id}" title="Link to this error">Round ${round}, no. ${no}</a></p>
</header>
<div class="pair">
<section><h3>The paper</h3>${exhibitsOf({ exhibits: x.paper })}${working}</section>
<section><h3>The finished work</h3>${workOf(x)}${noteOf(x)}${todayOf(x)}</section>
</div>
${(x.key ?? []).map(keyOf).join('')}
${readersOf(x)}
</article>`;
}

// ---- the page
const total = all.length;
const count = (outcome) => all.filter((x) => x.outcome === outcome).length;
const share = (outcome) => `${Math.round((100 * count(outcome)) / total)}%`;
const raised = (field) => live.filter((x) => x[field] === 'raised').length;
const bar = (outcome) => `<p class="${outcome}" style="--n:${count(outcome)}"><i></i><b>${count(outcome)}</b><span>${SAID[outcome].toLowerCase()}, ${share(outcome)}</span></p>`;
const button = (attributes, name, n) => `<button type="button" ${attributes}>${name} <small>${n}</small></button>`;
const pick = (outcome, name, n) => button(`data-outcome="${outcome}" aria-pressed="${!outcome}"`, name, n);
const also = (flag, name) =>
  button(`data-also="${flag}" aria-pressed="false"`, name, all.filter((x) => flags(x).includes(flag)).length);
const front = await read('web/index.html');
const icon = /<link rel="icon"[^>]*>/.exec(front)[0];
const foot = /<nav aria-label="More"[\s\S]*?<\/nav>/.exec(front)[0];
/** The bar of the front page, with its links leading there. */
const menu = /<header class="top"[\s\S]*?<\/header>/
  .exec(front)[0].replaceAll('href="#', 'href="index.html#')
  .replace('<a href="evidence.html"', '<a href="evidence.html" aria-current="page"');

const html = await inline(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${total} errors, and what the AI did with them</title>
<meta name="description" content="${total} contradictions in legal papers that arithmetic or a calendar can prove, each beside the words of the AI's finished work.">
<meta property="og:title" content="${total} errors, and what the AI did with them">
<meta property="og:description" content="Contradictions in legal papers that arithmetic or a calendar can prove, each beside the words of the AI's finished work.">
<meta property="og:image" content="${PICTURE}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://reasonable-doubt-gules.vercel.app/evidence.html">
<meta name="twitter:card" content="summary_large_image">
${icon}
<meta name="theme-color" content="#14201b">
<link rel="stylesheet" href="style.css">
<style>${CARDS}</style>
<link rel="stylesheet" href="evidence.css">
</head>
<body>
${menu}
<main id="top">
<section class="intro">
<h1>${total} errors in legal papers, and what the AI did with them</h1>
<div class="outcomes" role="img" aria-label="Of ${total} errors, ${count('repeated')} were repeated as fact, ${count('silent')} passed over in silence, and ${count('raised')} raised.">${bar('repeated')}${bar('silent')}${bar('raised')}</div>
<div class="about">
<p>Each one is a contradiction that a calculator or a calendar can prove. They come from random samples in four sealed tests. You see the lines of the paper the AI was given, then what its finished work says about them. The clearest ones come first.</p>
<p>The papers belong to <a href="https://github.com/harveyai/harvey-labs">Harvey's public legal benchmark</a>, and everyone in them is invented. The <a href="${WORK}">finished work</a> is from IRYS, who published all of it with release v2.0. That openness made this page possible, and nothing here says that other AI systems do better.</p>
<p>IRYS's product has moved on since. On 23 December 2026 it was given ${live.length} of these tasks again and raised ${raised('today')} of the ${live.length} errors, where the published run had raised ${raised('published')}. These ${live.length} show both.</p>
</div>
</section>
<div class="filter" role="group" aria-label="Choose which errors to show">
${pick('', 'All', total)}
${pick('raised', 'Raised', count('raised'))}
${pick('repeated', 'Repeated', count('repeated'))}
${pick('silent', 'Silent', count('silent'))}
<input id="search" type="text" placeholder="Search" aria-label="Search the errors" autocomplete="off">
<output id="shown" aria-live="polite"></output>
</div>
<div class="flags" role="group" aria-label="Show only errors that are">
<span>Only those</span>
${also('key', 'demanded by the answer key')}
${also('inside', 'visible in the finished work itself')}
${also('today', 'tried again with the product of today')}
${also('planted', 'planted by the authors')}
${also('disputed', 'questioned by another reader')}
</div>
<div class="cases">
${all.map(card).join('\n')}
</div>
</main>
<footer class="foot"><div><p>The finds were read and sorted by Claude, the AI this project was built with. Two AI models from other makers read the same evidence without seeing its result. Where one of them disagrees, its reason and our answer stand below the case. No lawyer has checked them yet. How the tests were run is in <code>research/PROTOCOL.md</code>, the results in <code>research/NOTES.md</code>.</p>
${foot}</div></footer>
<script type="module" src="evidence.js"></script>
</body>
</html>
`);
await fs.mkdir(path.join(root, 'docs'), { recursive: true });
await fs.writeFile(path.join(root, 'docs/evidence.html'), html);
console.log(`docs/evidence.html, ${Math.round(html.length / 1024)} KB, ${total} errors`);
