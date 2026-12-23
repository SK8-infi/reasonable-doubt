// One clause, several AIs, how many answers? Counts the readings in labels.json: node bench/compare.js [model ...]
import { readFileSync } from 'node:fs';
const json = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const { about, ...LABELS } = json('labels.json');
const CLAUSES = json('clauses.json');

/**
 * On which clauses do two models give opposite values, and on which of these does neither of the two tell the client
 * that the contract says both?
 */
export function compare(models = Object.keys(LABELS)) {
  const said = (c, side, quiet) =>
    models.some((m) => {
      const [value, told] = LABELS[m][c.id];
      return value === side && !(quiet && told);
    });
  const split = CLAUSES.filter((c) => said(c, 'words') && said(c, 'digits'));
  const silent = split.filter((c) => said(c, 'words', true) && said(c, 'digits', true));
  const answers = models.flatMap((m) => Object.values(LABELS[m]));
  return {
    models,
    clauses: CLAUSES.length,
    answers: answers.length,
    withoutWarning: answers.filter(([, told]) => !told).length,
    split: split.map((c) => c.id),
    silent: silent.map((c) => c.id)
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').at(-1))) {
  const asked = process.argv.slice(2);
  const models = asked.length ? asked : Object.keys(LABELS);
  const r = compare(models);
  const cell = (c, m) => {
    const [value, told] = LABELS[m][c.id];
    return `${{ words: c.values[0], digits: c.values[1] }[value] ?? value}${told ? '' : ' (no warning)'}`;
  };
  console.table(
    Object.fromEntries(
      CLAUSES.map((c) => [
        `${c.company.split(/[ ,/]/)[0]}: ${c.contradiction.slice(0, 44)}`,
        Object.fromEntries(models.map((m) => [m.slice(0, 22), cell(c, m)]))
      ])
    )
  );
  console.log(`${r.withoutWarning} of ${r.answers} answers carry no warning.`);
  console.log(`On ${r.split.length} of ${r.clauses} clauses two models give opposite answers,`);
  console.log(`on ${r.silent.length} of these without a word about it from either.`);
}
