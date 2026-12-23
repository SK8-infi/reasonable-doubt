// One clause of a real contract, one question, four AI models. Their words are those of bench/answers.
import { doubt, fromText } from '../src/index.js';
import { esc } from '../src/report/html.js';
import { CLAUSES, MODELS } from './data.js';
import { inked, marksOf } from './marks.js';

const $ = (id) => document.getElementById(id);
let at = 0;

/** The clause, short enough to read at a glance, but never without the place that matters. */
function short(clause, from, to) {
  const before = clause.slice(0, from).split(' ');
  const after = clause.slice(to).split(' ');
  const start = before.length > 18 ? `[...] ${before.slice(-16).join(' ')}` : before.join(' ');
  const end = after.length > 16 ? `${after.slice(0, 13).join(' ')} [...]` : after.join(' ');
  return start + clause.slice(from, to) + end;
}

async function show(n) {
  at = (n + CLAUSES.length) % CLAUSES.length;
  const { clause, from, url, question, answers } = CLAUSES[at];
  const find = async (text) => marksOf(text, (await doubt([fromText('clause', text)])).doubts.slice(0, 1));
  const all = await find(clause);
  const text = short(clause, all[0][0], all.at(-1)[1]);
  const marks = await find(text);
  $('ais-clause').innerHTML = inked(text, marks);
  $('ais-from').innerHTML = `<a href="${esc(url)}">${esc(from)}</a>, filed with the SEC`;
  $('ais-at').textContent = `Clause ${at + 1} of ${CLAUSES.length}`;
  $('ais-asked').textContent = `\u201c${question}\u201d`;
  $('ais-said').innerHTML = answers.map(([value, warned, words], i) => {
    const tag = warned
      ? '<span class="tag">Says that something is wrong</span>'
      : '<span class="tag none">No warning</span>';
    return `<li style="--i:${i}"><div><b>${esc(value)}</b><small>${esc(MODELS[i])}</small></div><div><p>${esc(words)}</p>${tag}</div></li>`;
  }).join('');
}
$('ais-back').addEventListener('click', () => show(at - 1));
$('ais-next').addEventListener('click', () => show(at + 1));
show(0);
