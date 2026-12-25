// How many of the errors that the answer keys ask for does an engine find? The rules are in ../PROTOCOL.md.
//
//   node research/agent/exam.mjs <folder> [<engine>]      for example  tmp  research/frozen-v6
//
// The labels are in exam.json. The papers come from the public repository of Harvey LAB and are kept in the folder.
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fetchDocs, load, store } from '../../eval/harvey.js';

/** The titles of exam 1: arithmetic, a calculation error, a summation or footing. */
export const EXAM_1 = /arithmetic|summation|footing|math|miscalculat|calculation (?:error|discrepan|mistake)/i;
/** The titles of exam 2, outside the tasks of exam 1. The text also needs two figures and a word or sign of calculation. */
export const EXAM_2 =
  /discrepan|inconsisten|do(?:es)? not (?:sum|add|equal|match|total|reconcile|tie|foot|correspond)|did not (?:sum|add|equal|match)|incorrect|\berror|erroneous|overstat|understat|wrong|mismatch|contradict|conflict/i;

const [folder, engine = '.'] = process.argv.slice(2);
if (folder) {
  const { exams } = JSON.parse(readFileSync(new URL('exam.json', import.meta.url), 'utf8'));
  const { examine, housekeeping } = await import(pathToFileURL(resolve(engine, 'src/examine.js')).href);
  mkdirSync(folder, { recursive: true });
  const db = store(join(folder, 'papers.sqlite'));
  for (const { name, errors } of exams) {
    let found = 0;
    for (const { task, papers, wrong, why } of errors) {
      const bad = await fetchDocs(db, papers.map((p) => `${task}/documents/${p}`));
      if (bad.length) throw new Error(`Not read: ${bad.join('; ')}`);
      const hits = examine(load(db, task)).doubts.filter((d) => !housekeeping(d) && new RegExp(wrong).test(d.title));
      found += hits.length > 0;
      console.log(hits.length ? 'found ' : 'missed', why, hits.length ? `\n         ${hits[0].title}` : '');
    }
    console.log(`${name}: ${found} of ${errors.length}\n`);
  }
}
