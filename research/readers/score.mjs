// How often do the two other readers agree with Claude, and what would the results be if one of them had decided alone?
//
//   node research/readers/score.mjs [all]      with "all": every case in which a reader disagrees, and our answer
//
// answers.json holds what the readers said, and Claude's label as it was before this comparison. rulings.json holds
// the answers to their objections. A ruling with "was" corrected a label.
import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const { readers, finds, outcomes, memos } = load('answers.json');
const rulings = load('rulings.json');
const NAMES = Object.keys(readers);
const count = (list, test) => list.filter(test).length;

/** 95% Wilson range of a share. */
function range(k, n) {
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const middle = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  const [share, low, high] = [p, middle - half, middle + half].map((x) => (100 * x).toFixed(1));
  return `${k} of ${n} = ${share}% (${low} to ${high})`;
}
/** Cohen's kappa: agreement beyond what chance alone would give. */
function kappa(pairs) {
  const n = pairs.length;
  const same = count(pairs, ([a, b]) => a === b) / n;
  const words = [...new Set(pairs.flat())];
  const chance = words.reduce(
    (sum, w) => sum + (count(pairs, ([a]) => a === w) / n) * (count(pairs, ([, b]) => b === w) / n),
    0
  );
  return (same - chance) / (1 - chance);
}
const agreement = (pairs) => `${range(count(pairs, ([a, b]) => a === b), pairs.length)}, kappa ${kappa(pairs).toFixed(2)}`;

function table(cases, kinds) {
  for (const name of NAMES) {
    const pairs = cases.filter((c) => c[name]).map((c) => [c.claude, c[name].answer]);
    console.log(`\n${readers[name]}\n  agrees with Claude in ${agreement(pairs)}`);
    for (const kind of kinds) {
      const row = kinds.map((k) => `${k} ${count(pairs, ([a, b]) => a === kind && b === k)}`).join(', ');
      console.log(`  Claude said ${kind.padEnd(9)} the reader: ${row}`);
    }
  }
  const [a, b] = NAMES;
  const both = cases.filter((c) => c[a] && c[b]);
  console.log(`\nThe two readers agree with each other in ${agreement(both.map((c) => [c[a].answer, c[b].answer]))}`);
  const alone = both.filter((c) => c[a].answer === c[b].answer && c[a].answer !== c.claude);
  console.log(`Both say the same and Claude something else: ${alone.length} (${alone.map((c) => c.id).join(', ')})`);
}
function shares(cases, kinds, who) {
  const of = (c) => (who === 'claude' ? c.claude : c[who]?.answer);
  const read = cases.filter((c) => of(c));
  return kinds.map((k) => `${k} ${range(count(read, (c) => of(c) === k), read.length)}`).join(' | ');
}

console.log(`THE FINDS IN THE PAPERS (${finds.length})`);
const KINDS = ['real', 'trivial', 'innocent'];
table(finds, KINDS);
console.log('\nThe share of real contradictions, by who decides');
for (const who of ['claude', ...NAMES]) console.log(`  ${who.padEnd(8)} ${shares(finds, KINDS, who)}`);
for (const round of ['1', '2', '3', '4'])
  for (const who of ['claude', ...NAMES])
    console.log(`  round ${round}, ${who.padEnd(8)} ${shares(finds.filter((c) => c.id.startsWith(`${round}.`)), ['real'], who)}`);

console.log(`\nWHAT THE FINISHED WORK DID WITH THE ERRORS (${outcomes.length})`);
const DEEDS = ['raised', 'repeated', 'silent'];
table(outcomes, DEEDS);
console.log('\nThe shares, by who decides');
for (const who of ['claude', ...NAMES]) console.log(`  ${who.padEnd(8)} ${shares(outcomes, DEEDS, who)}`);

console.log(`\nTHE MEMOS OF TODAY'S PRODUCT (${memos.length})`);
table(memos, DEEDS);
console.log('\nThe share that raised the error, by who decides');
for (const way of [...new Set(memos.map((c) => c.way))])
  for (const who of ['claude', ...NAMES])
    console.log(`  ${way.padEnd(17)} ${who.padEnd(8)} ${shares(memos.filter((c) => c.way === way), ['raised'], who)}`);

if (process.argv[2] === 'all')
  for (const [part, cases] of Object.entries({ finds, outcomes, memos }))
    for (const c of cases) {
      const against = NAMES.filter((name) => c[name] && c[name].answer !== c.claude);
      if (!against.length) continue;
      const ruling = rulings.find((r) => r.part === part && r.id === c.id);
      console.log(`\n${part} ${c.id} ${c.title}\n  Claude: ${c.claude}`);
      for (const name of against) console.log(`  ${name}: ${c[name].answer}. ${c[name].why}`);
      console.log(`  ${ruling.was ? `Corrected to ${ruling.label}` : 'Our answer'}: ${ruling.why}`);
    }
