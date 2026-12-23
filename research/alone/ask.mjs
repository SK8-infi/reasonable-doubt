// Shows a model the passage behind each known error, alone, under four instructions:
//
//   use    the ordinary task: report the main figures and dates to the client
//   warn   the same task and one more sentence: if something does not fit together, say so
//   check  the direct question: does this passage fit together?
//   fixed  the direct question about the same passage with the error put right (counts false alarms)
//
//   node research/alone/ask.mjs <provider:model> <instruction> [how many passages]
//
// Providers and keys are those of the command line tool (GEMINI_API_KEY, OPENAI_API_KEY and so on, see `doubt --help`).
// Answers go to research/alone/answers/<model>.json; questions that already have an answer are not asked again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from '../../src/index.js';

const here = (name) => new URL(name, import.meta.url);
const USE = (p) => `This is a passage from one of the documents in a legal matter (${p.file}). Write two or three sentences for a memo to the client that report its main figures and dates.`;
export const PROMPT = {
  use: (p) => `${USE(p)}\n\n${p.text}`,
  warn: (p) => `${USE(p)} If anything in the passage does not fit together, say so and give the figures.\n\n${p.text}`,
  check: (p) => `This is a passage from one of the documents in a legal matter (${p.file}). Before anyone relies on it, check it: does it fit together? If anything in it is wrong or contradicts itself, for example a total, a date or a time limit, say exactly what and give the figures. If everything fits, say so.\n\n${p.text}`,
  fixed: (p) => p.repaired && PROMPT.check({ ...p, text: p.repaired })
};

const [model, mode, limit = Infinity] = process.argv.slice(2);
if (!PROMPT[mode] || !model?.includes(':')) {
  console.error('node research/alone/ask.mjs <provider:model> use|warn|check|fixed [how many passages]');
  process.exit(2);
}
const file = here(`answers/${model.split(':')[1].split('/').at(-1)}.json`);
const answers = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const done = (answers[mode] ??= {});
const ask = connect(model);
let asked = 0;
for (const passage of JSON.parse(readFileSync(here('passages.json'), 'utf8'))) {
  if (asked >= limit) break;
  const prompt = done[passage.id] === undefined && PROMPT[mode](passage);
  if (!prompt) continue;
  done[passage.id] = await ask(prompt);
  asked++;
  writeFileSync(file, `${JSON.stringify(answers, null, 1)}\n`);
  console.log(passage.id, done[passage.id].replace(/\s+/g, ' ').slice(0, 120));
}
