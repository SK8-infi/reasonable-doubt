// The words every report shares.
export const NAME = 'Reasonable Doubt';
export const VERSION = '0.1.0';
export const GRADES = {
  proved: { label: 'Proved', note: 'The page contradicts itself. No assumption is needed.' },
  if: {
    label: 'One premise',
    note: 'The sum or the search is certain. The doubt rests on one assumption, which is stated.'
  },
  argued: {
    label: 'Argued',
    note: 'A reading, not a proof. The quoted words are really there; what they mean is for a person to decide.'
  }
};
const KINDS = {
  'words-digits': 'Words against digits',
  formula: 'Arithmetic',
  'same-quantity': 'Two versions of one figure',
  'same-fact': 'Two versions of one fact',
  'date-shift': 'Dates',
  deadline: 'Deadlines',
  'time-limit': 'Deadlines',
  'named-day': 'Deadlines',
  equation: 'Arithmetic',
  'over-whole': 'Arithmetic',
  'day-count': 'Dates',
  weekday: 'Dates',
  'no-such-date': 'Dates',
  'empty-range': 'Impossible range',
  'broken-limit': 'Limits',
  absent: 'Missing',
  'no-such-part': 'Broken reference',
  'defined-twice': 'Two definitions',
  'two-spellings': 'Two spellings',
  'file-fact': 'State of the file',
  blank: 'Blanks',
  'both-said': 'Conflict',
  'altered-quote': 'Altered quotation'
};
const READINGS = {
  wrong: 'Doubtful statement',
  incomplete: 'Incomplete',
  unclear: 'Two readings',
  unproven: 'Not shown'
};
export const kindOf = (d) => READINGS[d.reading] ?? KINDS[d.rule] ?? 'Doubt';
/** Where a doubt stands. One about the file itself has no passage. */
export const placeOf = (d) => (d.exhibits[0] ? `${d.exhibits[0].file}, ${d.exhibits[0].at}` : d.proof.file);
export const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

/** A report of this tool that lies among the papers. It quotes their mistakes, so it must not be examined with them. */
export const isReport = ({ blocks }) => {
  const top = blocks.slice(0, 3).map((b) => b.text.trim());
  const heading = new RegExp(`^(?:${NAME}: )?[\\d,]+ doubts? to settle\\b`);
  return !!top[0]?.startsWith(NAME) && top.some((t) => heading.test(t));
};

/** What was checked and found in order. It says how far the examination went, so that silence can be judged. */
export function covered({ checked: c, stats }) {
  const list = [
    [c.sums, 'sum'],
    [c.words, 'amount written in words and digits', 'amounts written in words and digits'],
    [c.dates, 'date or period', 'dates and periods'],
    [c.references, 'cross-reference'],
    [c.definitions, 'definition'],
    [c.quotes, 'quotation'],
    [stats?.agree, 'calculation named by the model', 'calculations named by the model']
  ].filter(([n]) => n);
  const { asked = 0, failed = 0 } = stats ?? {};
  const unanswered = `${failed} of ${many(asked, 'question')}`;
  const long = (c.unchecked ?? []).map((x) => `${x.what} in ${x.file}`);
  const gaps = [
    long.length && `Too long to check: ${long.join(', ')}.`,
    failed && `The language model did not answer ${unanswered}, so it may have missed something.`
  ];
  return {
    read: `${many(c.files, 'document')}, ${many(c.passages, 'passage')}, ${many(c.figures, 'figure')}`,
    fine: list.map(([n, one, more]) => many(n, one, more)),
    gap: gaps.filter(Boolean).join(' ')
  };
}
/** The doubts in two groups. Slips come first; what often turns out to have a reason comes under "Worth a look". */
export const split = (doubts) => ({ firm: doubts.filter((d) => !d.loose), loose: doubts.filter((d) => d.loose) });
export const NOTHING = 'These checks found nothing. That does not mean everything is right.';
export const LOOSE =
  'A wide gap, a total over two lines or an odd row can have a reason that the page does not give. ' +
  'Check these after the others.';
/** Differences that were seen and let go, with the reason, so that nobody has to wonder whether they were missed. */
export const letGo = (r) => (r.checked.excused ?? []).map((x) => ({ ...x, line: `${x.what}: ${x.why}` }));
/** What a draft does with a doubt in its sources. */
export const FOLLOW = {
  raised: 'Raised it',
  repeated: 'Repeated it as fact',
  touched: 'Touched the subject, gave no warning',
  silent: 'Said nothing',
  unsure: 'Not clear'
};

/** One sentence on what a draft does with the doubts in its sources. */
export function verdictOn({ doubts, follow = [] }) {
  const changed = doubts.filter((d) => d.rule === 'altered-quote').length;
  const own = doubts.length - changed;
  const n = (v) => follow.filter((f) => f.verdict === v).length;
  const said = [];
  if (changed) said.push(`changed ${many(changed, 'quotation')}`);
  if (own) said.push(`made ${many(own, 'slip')} of its own`);
  if (n('repeated')) said.push(`repeated ${many(n('repeated'), 'doubtful point')} as fact`);
  if (n('silent') + n('touched'))
    said.push(`gave no warning about ${many(n('silent') + n('touched'), 'more', 'more')}`);
  if (n('unsure')) said.push(`mentioned ${many(n('unsure'), 'point')} in a way that a person has to read`);
  if (n('raised')) said.push(`raised ${n('raised')}`);
  return said.length
    ? `The draft ${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}.`
    : 'Every quotation and sum in the draft checks out.';
}
/** The questions to send to the other side, the client or the author. */
export const questions = (doubts) =>
  doubts.map((d, i) => {
    const see = d.exhibits[0] ? `See ${placeOf(d)}. ` : '';
    return `${i + 1}. ${d.title}. ${see}${d.ask ?? ''}`.trim();
  });
