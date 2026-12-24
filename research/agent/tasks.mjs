// Writes the papers of tasks as Markdown files, the way run.py takes them:
//
//   node research/agent/tasks.mjs <folder> <id> [<id> ...]      for example 3.59 3.10 4.40 3.5 2.29 3.32
//
// The ids are those of research/evidence.json. The papers come from the public repository of Harvey LAB.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchDocs, load, store, RAW } from '../../eval/harvey.js';

const cases = JSON.parse(readFileSync(new URL('../evidence.json', import.meta.url), 'utf8'));
const whole = JSON.parse(readFileSync(new URL('../whole/tasks.json', import.meta.url), 'utf8'));
const [to, ...ids] = process.argv.slice(2);
if (!ids.length) {
  console.error('node research/agent/tasks.mjs <folder> <id> [<id> ...]');
  process.exit(2);
}

export const markdown = (file) => {
  let text = '';
  let table = null;
  for (const b of file.blocks) {
    if (b.cells) {
      if (b.table !== table) text += '\n';
      text += `| ${b.cells.map((c) => c.text.replace(/\|/g, '/').replace(/\s+/g, ' ')).join(' | ')} |\n`;
    } else text += `\n${b.text}\n`;
    table = b.cells ? b.table : null;
  }
  return `${text.trim()}\n`;
};

const db = store(join(to, 'papers.sqlite'));
for (const id of ids) {
  const { task, title } = cases.find((c) => c.id === id);
  const { papers } = whole.find((t) => t.id === id);
  const bad = await fetchDocs(db, papers.map((name) => `${task}/documents/${name}`));
  if (bad.length) throw new Error(`Not read: ${bad.join('; ')}`);
  const { instructions } = await (await fetch(`${RAW}${task}/task.json`)).json();
  mkdirSync(join(to, id, 'documents'), { recursive: true });
  for (const f of load(db, task)) writeFileSync(join(to, id, 'documents', `${f.name.split('/').at(-1)}.md`), markdown(f));
  writeFileSync(join(to, id, 'task.json'), `${JSON.stringify({ id, task, title, instructions }, null, 1)}\n`);
  console.log(id, papers.length, 'papers', title);
}
