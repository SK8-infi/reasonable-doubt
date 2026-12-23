import { GRADES, NAME, kindOf, covered, many, questions, verdictOn } from './words.js';

const mark = (e) => {
  let out = '', at = 0;
  for (const [a, b] of [...(e.mark ?? [])].sort((x, y) => x[0] - y[0])) { if (a < at) continue; out += `${e.quote.slice(at, a)}**${e.quote.slice(a, b).trim()}**`; at = b; }
  return (out + e.quote.slice(at)).replace(/\|/g, '·');
};
const one = (d, i) => [
  `### ${i + 1}. ${d.title}`, '', `*${GRADES[d.grade].label}* · ${kindOf(d)}`, '',
  ...d.exhibits.slice(0, 12).flatMap((e) => [`> ${mark(e)}`, `> <br>${e.file}, ${e.at}`, '']), ...(d.exhibits.length > 12 ? [`(${d.exhibits.length - 12} more lines)`, ''] : []),
  ...(d.grade !== 'argued' && d.shown ? [`Checked: ${d.shown}`, ''] : []), ...(d.premise ? [`Assumes: ${d.premise}`, ''] : []), ...(d.hint ? [d.hint, ''] : []), ...(d.note ? [d.note, ''] : []), ...(d.matters ? [`Why it matters: ${d.matters}`, ''] : []), `**${d.ask ?? ''}**`, '',
].join('\n');

export function markdown(r) {
  const c = covered(r);
  return [
    `# ${NAME}: ${many(r.doubts.length, 'doubt')} to settle`, '', `Read: ${c.read}.${c.fine.length ? ` Checked and in order: ${c.fine.join(', ')}.` : ''}`, '',
    ...(r.draft ? [`## The draft: ${r.draft.name}`, '', verdictOn(r.draft), '', r.draft.doubts.map(one).join('\n'), '', ...(r.draft.follow?.length ? ['| Doubt in the sources | What the draft does with it |', '|---|---|', ...r.draft.follow.map((f) => `| ${f.title.replace(/\|/g, '·')} | ${f.verdict} |`), ''] : [])] : []),
    '## Doubts', '', r.doubts.length ? r.doubts.map(one).join('\n') : 'None found by these checks.', '',
    ...(r.housekeeping?.length ? ['## State of the papers', '', ...r.housekeeping.map((d) => `- ${d.title} (${d.exhibits[0] ? `${d.exhibits[0].file}, ${d.exhibits[0].at}` : d.proof.file}; ${d.shown})`), ''] : []),
    ...(r.doubts.length ? ['## Questions to send', '', ...questions(r.doubts), ''] : []),
    ...(r.explained?.length ? ['## Raised, then settled by the documents themselves', '', ...r.explained.map((d) => `- ${d.title}. Settled by: "${d.explained.quote.replace(/\|/g, '·')}" (${d.explained.file}, ${d.explained.at})`), ''] : []),
    '## What the grades mean', '', ...Object.values(GRADES).map((g) => `- **${g.label}**: ${g.note}`), '', 'This is a check, not legal advice. It says what does not fit. It does not say that everything else is right.', '',
  ].join('\n');
}
