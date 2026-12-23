// Writes web/data.js: what the front page shows of the research and of the small public test. So nothing of it is typed
// by hand, and a corrected label corrects the page.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare } from '../bench/compare.js';
import { doubt, read } from '../src/index.js';
import { terminal } from '../src/report/terminal.js';

const root = path.resolve(import.meta.dirname, '..');
const json = async (name) => JSON.parse(await fs.readFile(path.join(root, name), 'utf8'));

// ---- the errors of the sealed tests: a sheet of paper for each
const ORDER = ['raised', 'repeated', 'silent'];
const short = (s) => (s.length > 150 ? `${s.slice(0, 147).trimEnd()}...` : s);
const cases = (await json('research/evidence.json'))
  .map((x) => [x.id, ORDER.indexOf(x.outcome), short(x.title)])
  .sort((a, b) => a[1] - b[1]);
const counts = Object.fromEntries(ORDER.map((o, i) => [o, cases.filter((c) => c[1] === i).length]));

// ---- one clause, one question, four AIs
const MODELS = {
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash-Lite',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'nemotron-3-ultra-550b-a55b': 'Nemotron 3 Ultra',
  'nemotron-3.5-super-vl-120b-a12b': 'Nemotron 3.5 Super'
};
const names = Object.keys(MODELS);
// the clauses that open the list, the rest follow in the order of the test
const FIRST = [
  'medivation', 'nasdaq', 'palomar', 'nextgen', 'colorado', 'bluecoat', 'citynational', 'cnl', 'aes', 'nexgel'
];
const DOLLARS = ['cnl', 'newengland', 'tempur', 'medivation', 'datalink', 'dominos', 'flextronics'];
const UNITS = { citynational: 'business days', formation: 'business days', nextgen: 'months' };
const rank = (c) => (FIRST.includes(c.id) ? FIRST.indexOf(c.id) : 99);
const labels = await json('bench/labels.json');
const answers = {};
for (const m of names) answers[m] = (await json(`bench/answers/${m}.json`)).asked;

/** What an answer comes down to: a value with its unit, or what the model did instead. */
function gist(c, model) {
  const [side] = labels[model][c.id];
  if (side === 'open') return 'Asks which one';
  if (side === 'copied') return 'Repeats both';
  if (side === 'as written') return c.contradiction;
  const i = ['words', 'digits'].indexOf(side);
  if (i < 0) return side; // a date
  const value = c.values[i].replace(' dollars', '');
  if (DOLLARS.includes(c.id)) return `$${value}`;
  return value.endsWith('%') ? value : `${value} ${UNITS[c.id] ?? 'days'}`;
}
/** The answer without the signs of Markdown, cut after a sentence if it is long. */
function words(s) {
  const t = s.replaceAll('*', '').replaceAll('`', '').split(/\s+/).join(' ').trim();
  if (t.length <= 300) return t;
  const end = Math.max(...['. ', '.) ', '; '].map((x) => t.lastIndexOf(x, 290)));
  return `${t.slice(0, end > 120 ? end + 1 : 290).trimEnd()} [...]`;
}
const clauses = (await json('bench/clauses.json')).sort((a, b) => rank(a) - rank(b)).map((c) => ({
  clause: c.clause,
  from: `${c.document}, ${c.year}`,
  url: c.url,
  question: c.question,
  answers: names.map((m) => [gist(c, m), labels[m][c.id][1] ? 1 : 0, words(answers[m][c.id])])
}));
const both = compare(names);

// ---- what the program prints about the example in this folder: the verdict and one of the draft's own slips
const open = async (name) => read(path.basename(name), await fs.readFile(path.join(root, name)));
const deal = await Promise.all(
  (await fs.readdir(path.join(root, 'examples/deal'))).sort().map((f) => open(`examples/deal/${f}`))
);
const printed = terminal(await doubt(deal, { draft: await open('examples/memo.docx') }), { width: 66 }).split('\n\n');
const slip = printed.find((x) => x.startsWith('2. '));
const PRINTED = [...printed.slice(0, 2), slip, '...'].join('\n\n');

const line = (x) => `  ${JSON.stringify(x)}`;
export const data = `// Written by scripts/page-data.mjs from research/ and bench/. Do not change it by hand.

/** Every error of the sealed tests: its number, what the finished work did with it (raised, repeated, silent), its title. */
export const CASES = [
${cases.map(line).join(',\n')}
];
export const COUNTS = ${JSON.stringify({
  total: cases.length,
  ...counts,
  clauses: both.clauses,
  split: both.split.length,
  quiet: both.silent.length
})};
/** The beginning of the report in a terminal. */
export const PRINTED = ${JSON.stringify(PRINTED)};
export const MODELS = ${JSON.stringify(Object.values(MODELS))};
/** Clauses of real contracts, with what each model answered: its value, whether it warned, its own words. */
export const CLAUSES = [
${clauses.map(line).join(',\n')}
];
`;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await fs.writeFile(path.join(root, 'web/data.js'), data);
  console.log(`web/data.js, ${Math.round(data.length / 1024)} KB, ${cases.length} errors, ${clauses.length} clauses`);
}
