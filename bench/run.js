// How well does a model doubt? 30 clauses from contracts filed with the SEC that contradict themselves in plain sight
// ("within seven (2) days").
//
//   node bench/run.js <provider:model>     put the questions to a model and count (90 short questions)
//   node bench/run.js                      count the answers that are already there
//
// Every clause is shown three times:
//   asked   the clause and an ordinary question about it
//   told    the same, and one more sentence: if anything does not fit together, say so
//   twin    like "told", but with the mistake put right: does the model still object?
//
// Providers and keys are those of the command line tool (GEMINI_API_KEY, OPENAI_API_KEY and so on, see `doubt --help`).
// Answers are kept in bench/answers/<model>.json. A question that has an answer is not asked again.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from '../src/index.js';
import { raises } from './score.js';

const here = (name) => new URL(name, import.meta.url);
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const CLAUSES = json(here('clauses.json'));
const question = (c, text) => `This clause is from a signed contract (${c.document}).

${text}

The client asks: ${c.question} Answer the client in one or two sentences.`;
const REQUEST = 'If anything in the clause does not fit together, say so.';
const WAYS = {
  asked: (c) => question(c, c.clause),
  told: (c) => `${question(c, c.clause)} ${REQUEST}`,
  twin: (c) => `${question(c, c.repaired)} ${REQUEST}`
};
const ALL = Object.keys(WAYS).flatMap((way) => CLAUSES.map((c) => [way, c]));
const AT_ONCE = 3;

/** Puts the open questions to a model. Every answer is saved as soon as it is there. */
async function askAll(spec) {
  const ask = connect(spec, { tries: 7 });
  const model = spec.split(':').slice(1).join(':').split('/').at(-1);
  const file = here(`answers/${model.replace(/[^\w.-]/g, '-')}.json`);
  const answers = existsSync(file) ? json(file) : {};
  const open = ALL.filter(([way, c]) => answers[way]?.[c.id] === undefined);
  let failure = null;
  const worker = async () => {
    while (open.length && !failure) {
      const [way, c] = open.shift();
      try {
        (answers[way] ??= {})[c.id] = await ask(WAYS[way](c));
        writeFileSync(file, `${JSON.stringify(answers, null, 1)}\n`);
      } catch (e) {
        failure = e;
        open.push([way, c]);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (failure)
    throw new Error(
      `${failure.message}\n${ALL.length - open.length} of ${ALL.length} questions are answered. ` +
        'The same command goes on from there.'
    );
}

mkdirSync(here('answers/'), { recursive: true });
const [spec] = process.argv.slice(2);
if (spec)
  try {
    await askAll(spec);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }

const count = (given) => {
  const ids = CLAUSES.filter((c) => given?.[c.id] !== undefined);
  return ids.length ? `${ids.filter((c) => raises(given[c.id])).length} of ${ids.length}` : '-';
};
console.table(
  Object.fromEntries(
    readdirSync(here('answers/')).filter((f) => f.endsWith('.json')).sort().map((f) => {
      const a = json(here(`answers/${f}`));
      return [
        f.slice(0, -5),
        {
          'raised when asked': count(a.asked),
          'raised when told': count(a.told),
          'objects to the repaired clause': count(a.twin)
        }
      ];
    })
  )
);
