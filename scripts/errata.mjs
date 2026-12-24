// Writes research/errata-harvey-labs.md: tasks of the benchmark in which a paper contradicts itself and a grading
// criterion relies on the figure in doubt.
//   node scripts/errata.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const at = (name) => new URL(`../research/${name}`, import.meta.url);
const json = (name) => JSON.parse(readFileSync(at(name), 'utf8'));
const COMMIT = '7be41d57fd5a6e97b5f246a029e810f83d09cd96';
const cases = new Map(json('evidence.json').map((c) => [c.id, c]));
const tasks = new Map();
for (const k of json('labels/answer-key.json')) {
  const id = `${k.round}.${k.n}`;
  const c = cases.get(id);
  if (!c) throw new Error(`no evidence for ${id}`);
  if (!tasks.has(id)) tasks.set(id, { ...c, criteria: [] });
  tasks.get(id).criteria.push(k);
}
// Found while the program was built, before the sealed rounds, and read by hand like the others.
const EARLY = [
  {
    task: 'contracts/corporate-ma/merger-agreement-playbook-escalation',
    paper: 'the e-mail with the instruction',
    says:
      'It counts Friday, July 11, 2025 as three business days before Monday, July 14. It is one business day; three would be Wednesday, July 9',
    criteria: 'C-041'
  },
  {
    task: 'capital-markets/draft-comfort-letter-request',
    paper: '"June 6, 2025 (being three business days prior to the expected pricing date)"',
    says: 'The pricing date is Monday, June 9, one business day later',
    criteria: 'C-022'
  },
  {
    task: 'corporate-governance/draft-markup-of-proposed-settlement-agreement',
    paper: 'the table of nine hospitals',
    says: 'The lines add up to $22,200,000, but the subtotal says $24,200,000',
    criteria: 'C-004'
  }
];
const link = (task) => `[\`${task}\`](https://github.com/harveyai/harvey-labs/tree/${COMMIT}/tasks/${task})`;
const list = [...tasks.values()].sort((a, b) => a.task.localeCompare(b.task));
const points = list.reduce((n, c) => n + c.criteria.length, 0);
const text = `# Errata for Harvey LAB

[Harvey LAB](https://github.com/harveyai/harvey-labs) is a public benchmark for legal AI with 1,749 tasks that come with papers. In the ${list.length} tasks below, a paper contradicts itself, and ${points} grading criteria ask for the figure in doubt or rely on it. So a piece of work that follows the mistake earns the point, and one that corrects it may lose it.

This is no complaint. The papers are invented, long and full of figures, and a mistake like this is what real papers contain, too. That is why we suggest to keep them:

1. **Correct the paper**, where the mistake was not intended. Or, better:
2. **Keep the paper and change the criterion:** full marks for work that names both figures and says which one it uses.

All of them come from random samples, so the benchmark holds more. The program that found them, [Reasonable Doubt](../README.md), reads the papers of all tasks in about two minutes. How each one was checked is in [NOTES.md](NOTES.md). Others have reported single errors before, for example in issues [198](https://github.com/harveyai/harvey-labs/issues/198), [209](https://github.com/harveyai/harvey-labs/issues/209), [248](https://github.com/harveyai/harvey-labs/issues/248) and [256](https://github.com/harveyai/harvey-labs/issues/256).

The tasks are those of commit \`${COMMIT.slice(0, 7)}\`.

${list.map((c, i) => `### ${i + 1}. ${link(c.task)}

- **The paper:** \`${c.paper[0].file}\`, ${c.paper[0].at}
- **The contradiction:** ${c.title}
- **${c.criteria.length > 1 ? 'Criteria' : 'Criterion'}:** ${c.criteria.map((k) => `${k.criterion}, "${k.asks.split(': PASS if')[0].replace(/"/g, "'")}"`).join('; ')}
`).join('\n')}
## Three more

These were found while the program was built, so they are not part of the random samples.

${EARLY.map((e) => `- ${link(e.task)}, criterion ${e.criteria}. The paper: ${e.paper}. ${e.says}.`).join('\n')}

---

This file is written by \`scripts/errata.mjs\` from [\`labels/answer-key.json\`](labels/answer-key.json) and [\`evidence.json\`](evidence.json).
`;
writeFileSync(at('errata-harvey-labs.md'), text);
console.log(`${list.length} tasks, ${points} criteria`);
