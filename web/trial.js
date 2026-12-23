// Four suggestions, two good and two bad. The kernel decides each one here in the browser, as it does for every doubt.
import { examine } from '../src/examine.js';
import { verify, fromText } from '../src/index.js';
import { esc } from '../src/report/html.js';
import { inked } from './marks.js';

const $ = (id) => document.getElementById(id);
const premiums = fromText('Insurance schedule.csv', `General liability,"$2,400,000"
Property,"$2,800,000"
Workers' compensation,"$1,300,000"
Umbrella,"$450,000"
Commercial automobile,"$250,000"
Liquor liability,"$150,000"
Directors and officers,"$350,000"
Total,"$7,200,000"`);
const mail = fromText(
  'E-mail of the client.txt',
  'The completed memorandum must be delivered to the Committee by end of day Friday, July 11, 2025. This satisfies the Policy requirement that escalation memos be provided at least three business days before the scheduled Committee meeting (July 14).'
);
const terms = fromText('Term sheet.txt', `The Buyer pays a deposit of $1.2 million at signing.

The deposit of $1,215,000 stays in escrow until completion.

The Tenant may end the lease with ninety (90) days of notice.`);
/** A suggestion as a language model would send it: the rule, the exact words, the figures. */
const pair = (rule, quotes, figures) => ({
  rule,
  exhibits: quotes.map((quote) => ({ file: terms.name, quote })),
  proof: { figures: Object.fromEntries(figures.map(([name, exhibit, raw]) => [name, { exhibit, raw }])) }
});
const TRIES = [
  {
    says: 'The seven premiums do not add up to the total.',
    file: premiums,
    doubt: examine([premiums]).doubts[0],
    so: 'No. The page says $7,200,000.'
  },
  {
    says: 'One place says $1.2 million, another $1,215,000.',
    file: terms,
    doubt: pair(
      'same-quantity',
      ['a deposit of $1.2 million', 'The deposit of $1,215,000'],
      [['a', 0, '$1.2 million'], ['b', 1, '$1,215,000']]
    )
  },
  {
    says: 'The lease gives \u201csixty (90) days of notice\u201d.',
    file: terms,
    doubt: pair('words-digits', ['with sixty (90) days of notice'], [['w', 0, 'sixty'], ['d', 0, '90']])
  },
  {
    says: 'Friday is not three business days before Monday.',
    file: mail,
    doubt: examine([mail]).doubts[0],
    so: 'No. The memo comes on 11 July, and a weekend follows.'
  }
];
const YES = '<svg viewBox="0 0 24 24" aria-label="Yes"><path d="m4 13 5 5L20 6"/></svg>';
const NO = '<svg viewBox="0 0 24 24" aria-label="No"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12h10"/></svg>';

/** The paper with the quoted figures marked, as far as the quotations are in it. */
function sheet({ file, doubt: d }) {
  const marks = d.exhibits.flatMap((e) => {
    const figures = Object.values(d.proof.figures ?? {}).filter((f) => d.exhibits[f.exhibit] === e);
    const spans = e.mark ?? figures.map((f, i) => [e.quote.indexOf(f.raw), e.quote.indexOf(f.raw) + f.raw.length, i]);
    return spans.map(([a, b, side]) => ({ e, a, b, side }));
  });
  const shown = (b) => {
    const here = marks.filter(({ e }) => b.text.includes(e.quote)).map(({ e, a, b: to, side }) => {
      const from = b.text.indexOf(e.quote);
      const second = d.exhibits.length > 1 ? d.exhibits.indexOf(e) > 0 : side > 1;
      return [from + a, from + to, second ? 2 : 1];
    });
    return inked(b.text, here.sort((x, y) => x[0] - y[0]));
  };
  if (!file.name.endsWith('.csv')) return file.blocks.map((b) => `<p>${shown(b)}</p>`).join('');
  const rows = file.blocks.map((b) => `<tr>${shown(b).split(' | ').map((c) => `<td>${c}</td>`).join('')}</tr>`);
  return `<table>${rows.join('')}</table>`;
}

/** What each of the three gates says about a suggestion: [question, answer, passed]. */
function gates({ doubt: d, file, so }) {
  const r = verify(structuredClone(d), [file]);
  const why = r.why && `${r.why[0].toUpperCase()}${r.why.slice(1)}.`;
  const n = d.exhibits.length;
  const quotes = n === 1 ? 'The quotation was' : n === 2 ? 'Both quotations were' : `All ${n} quotations were`;
  const missing = /passage is not in/.test(r.why ?? '');
  const figures = r.ok
    ? `${r.shown.split(/, not |; /)[0]}.`
    : `${Object.values(d.proof.figures).map((f) => f.raw).join(' and ')} are there.`;
  return {
    good: r.ok,
    steps: [
      ['Is it on the page?', missing ? why : `Yes. ${quotes} found, letter for letter.`, !missing],
      ['What do the figures say?', missing ? '' : figures, true],
      ['Can both be true?', missing ? '' : r.ok ? so : `Yes. ${why}`, r.ok]
    ].slice(0, missing ? 1 : 3)
  };
}

function show(n) {
  const x = TRIES[n];
  for (const [i, b] of [...$('tries').children].entries()) {
    b.setAttribute('aria-checked', i === n);
    b.tabIndex = i === n ? 0 : -1;
  }
  const { good, steps } = gates(x);
  const rest = ['What do the figures say?', 'Can both be true?'].slice(steps.length - 1);
  const passed = steps.map(
    ([q, a, ok], i) => `<li class="${ok ? 'pass' : 'stop'}" style="--i:${i + 1}">${ok ? YES : NO}<b>${q}</b><span>${esc(a)}</span></li>`
  );
  $('trial').innerHTML = `
<p class="file">${esc(x.file.name)}</p>
<div class="page">${sheet(x)}</div>
<ol class="gates">${passed.join('')}${rest.map((q) => `<li>${OPEN}<b>${q}</b></li>`).join('')}</ol>
<b class="stamp ${good ? 'good' : 'drop'}" style="--i:${steps.length + 1}">${good ? 'Proved' : 'Dropped'}</b>`;
}

$('tries').innerHTML = TRIES.map((x) => `<button type="button" role="radio">${esc(x.says)}</button>`).join('');
$('tries').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  show([...$('tries').children].indexOf(b));
  // on a small screen the answer is further down
  if ($('trial').getBoundingClientRect().top > innerHeight * 0.6) $('trial').scrollIntoView({ block: 'start' });
});
$('tries').addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const n = ([...$('tries').children].indexOf(document.activeElement) + step + TRIES.length) % TRIES.length;
  show(n);
  $('tries').children[n].focus();
});
show(0);
