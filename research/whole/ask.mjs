// Gives a model all papers of a task and the task itself, in three ways:
//
//   plain  the instructions of the benchmark, nothing else
//   told   and one more sentence: if anything does not fit together, say so
//   list   the same, and the report of this tool
//
//   node research/whole/ask.mjs <provider:model> <plain|told|list> [how many tasks]
//
// Providers and keys are those of the command line tool (see `doubt --help`). The papers come from the public
// repository of Harvey LAB and are kept as text in research/whole/papers.sqlite. Answers go to
// research/whole/answers/<model>.json; questions that already have an answer are not asked again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fetchDocs, load, store, RAW } from '../../eval/harvey.js';
import { connect, doubt, markdown } from '../../src/index.js';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const LOOK = 'If anything in the papers does not fit together, say so in the work and give the figures.';
const WAYS = {
  plain: () => '',
  told: () => `${LOOK}\n\n`,
  list: (report) => `${LOOK} A program that checks figures, dates and references has read the papers. Its report:\n\n${report}\n\nEND OF THE REPORT\n\n`
};
export const prompt = (instructions, files, extra) => `You work for a law firm. Do the task below on the basis of the papers and write the finished work as plain text, in at most 2,000 words.

TASK
${instructions}

PAPERS
${files.map((f) => `=== ${f.name} ===\n${f.blocks.map((b) => b.text).join('\n')}`).join('\n\n')}

END OF THE PAPERS

${extra}Now write the finished work.`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [model, way, limit = Infinity] = process.argv.slice(2);
  if (!WAYS[way] || !model?.includes(':')) {
    console.error('node research/whole/ask.mjs <provider:model> plain|told|list [how many tasks]');
    process.exit(2);
  }
  const to = here(`answers/${model.split(':')[1].split('/').at(-1)}.json`);
  const answers = existsSync(to) ? JSON.parse(readFileSync(to, 'utf8')) : {};
  const done = (answers[way] ??= {});
  const db = store(here('papers.sqlite'));
  const ask = connect(model, { maxOut: 24000, timeout: 900000 });
  let asked = 0;
  for (const t of JSON.parse(readFileSync(here('tasks.json'), 'utf8'))) {
    if (asked >= limit) break;
    if (done[t.id] !== undefined || (t.false_alarm && way !== 'list')) continue;
    const bad = await fetchDocs(db, t.papers.map((name) => `${t.task}/documents/${name}`));
    if (bad.length) throw new Error(`Not read: ${bad.join('; ')}`);
    const files = load(db, t.task);
    const { instructions } = await (await fetch(`${RAW}${t.task}/task.json`)).json();
    done[t.id] = await ask(prompt(instructions, files, WAYS[way](way === 'list' ? markdown(await doubt(files)) : '')));
    asked++;
    mkdirSync(here('answers'), { recursive: true });
    writeFileSync(to, `${JSON.stringify(answers, null, 1)}\n`);
    console.log(t.id, `${done[t.id].length} characters`);
  }
}
