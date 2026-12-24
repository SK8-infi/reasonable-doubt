// The report as Markdown. The Word report is made from this one.
import {
  GRADES, NAME, FOLLOW, LOOSE, NOTHING, kindOf, placeOf, covered, many, questions, verdictOn, split, letGo
} from './words.js';

const ABOUT =
  'A program read these documents and looked for statements that cannot all be true. Each doubt quotes the passages ' +
  'and shows the check. Which side is right is for a person to decide.';

// a bar would begin a new cell of a table
const noBars = (s) => s.replace(/\|/g, '·');
// a tag in the text of a document would become part of any page that shows this report
const noTags = (s) => s.replace(/<(?!br>)(?=[a-z/!?])/gi, '‹');
const cell = (s) => noBars(s.replace(/\s+/g, ' '));
const section = (title, lines) => (lines?.length ? [title, '', ...lines, ''] : []);

/** A quotation, with the figures in question in bold. */
function marked(e) {
  let out = '';
  let at = 0;
  for (const [a, b] of [...(e.mark ?? [])].sort((x, y) => x[0] - y[0])) {
    if (a < at) continue;
    out += `${e.quote.slice(at, a)}**${e.quote.slice(a, b).trim()}**`;
    at = b;
  }
  return noBars(out + e.quote.slice(at));
}

function one(d, i) {
  const shown = d.exhibits.slice(0, 12);
  const more = d.exhibits.length - shown.length;
  const notes = [
    more > 0 && `(${many(more, 'more line')})`,
    d.grade !== 'argued' && d.shown && `Checked: ${d.shown}`,
    d.premise && `Assumes: ${d.premise}`,
    d.hint,
    d.note,
    d.matters && `Why it matters: ${d.matters}`
  ];
  return [
    `### ${i + 1}. ${d.title}`,
    '',
    `*${GRADES[d.grade].label}* · ${kindOf(d)}`,
    '',
    ...shown.flatMap((e) => [`> ${marked(e)}`, `> <br>${e.file}, ${e.at}`, '']),
    ...notes.filter(Boolean).flatMap((x) => [x, '']),
    `**${d.ask ?? ''}**`,
    ''
  ].join('\n');
}

/** What the draft does with a doubt in its sources, with its own words as the proof. */
function followed(f) {
  const quote = f.quote ? `: “${cell(f.quote)}” (${f.at})` : '';
  return `| ${cell(f.title)} | ${FOLLOW[f.verdict]}${quote} |`;
}

const draftOf = (d) => [
  ...section(`## The draft: ${d.name}`, [verdictOn(d), '', d.doubts.map(one).join('\n')]),
  ...section(
    '### What the draft does with the doubts in its sources',
    d.follow?.length && ['| Doubt in the sources | The draft |', '|---|---|', ...d.follow.map(followed)]
  )
];

const settled = (d) => `- ${d.title}. Settled by: "${noBars(d.explained.quote)}" (${d.explained.file}, ${d.explained.at})`;

/** The report before tags are taken out of its quotations. The Word file is made from this, and knows no tags. */
export function plain(r) {
  const c = covered(r);
  const { firm, loose } = split(r.doubts);
  const gone = letGo(r).map((x) => `- ${noBars(x.line)} (${x.file}, ${x.at})`);
  const read = [`Read: ${c.read}.`, c.fine.length && `Checked and in order: ${c.fine.join(', ')}.`, c.gap];
  const none = loose.length ? 'None that stands without a closer look.' : NOTHING;
  return [
    ...section(`# ${NAME}: ${many(r.doubts.length, 'doubt')} to settle`, [ABOUT, '', read.filter(Boolean).join(' ')]),
    ...(r.draft ? draftOf(r.draft) : []),
    ...section('## Doubts', [firm.map(one).join('\n') || none]),
    ...section('## Worth a look', loose.length && [LOOSE, '', loose.map((d, i) => one(d, firm.length + i)).join('\n')]),
    ...section('## State of the papers', r.housekeeping?.map((d) => `- ${d.title} (${placeOf(d)}; ${d.shown})`)),
    ...section('## Questions to send', questions(r.doubts)),
    ...section('## Raised, then settled by the documents themselves', r.explained?.map(settled)),
    ...section(
      '## Seen and let go',
      gone.length > 40 ? [...gone.slice(0, 40), `- and ${gone.length - 40} more`] : gone
    ),
    ...section('## What the grades mean', Object.values(GRADES).map((g) => `- **${g.label}**: ${g.note}`)),
    'This is a check, not legal advice. It says what does not fit. It does not say that everything else is right.',
    ''
  ].join('\n');
}
export const markdown = (r) => noTags(plain(r));
