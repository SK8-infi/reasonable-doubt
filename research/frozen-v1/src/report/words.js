// The words every report shares.
export const NAME = 'Reasonable Doubt';
export const VERSION = '0.1.0';
export const GRADES = {
  proved: { label: 'Proved', note: 'The page contradicts itself. No assumption is needed.' },
  if: { label: 'One premise', note: 'The sum or the search is certain. The doubt rests on one assumption, which is stated.' },
  argued: { label: 'Argued', note: 'A reading, not a proof. The quoted words are really there; what they mean is for a person to decide.' },
};
const KINDS = { 'words-digits': 'Words against digits', formula: 'Arithmetic', 'same-quantity': 'Two versions of one figure', 'same-fact': 'Two versions of one fact', 'date-shift': 'Dates', deadline: 'Deadlines', 'time-limit': 'Deadlines', equation: 'Arithmetic', 'day-count': 'Dates', weekday: 'Dates', 'no-such-date': 'Dates', 'empty-range': 'Impossible range', absent: 'Missing', 'no-such-part': 'Broken reference', 'defined-twice': 'Two definitions', 'two-spellings': 'Two spellings', 'file-fact': 'State of the file', blank: 'Blanks', 'both-said': 'Conflict', 'altered-quote': 'Altered quotation' };
const READINGS = { wrong: 'Doubtful statement', incomplete: 'Incomplete', unclear: 'Two readings', unproven: 'Not shown' };
export const kindOf = (d) => READINGS[d.reading] ?? KINDS[d.rule] ?? 'Doubt';
export const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

/** What was checked and found in order. It says how far the examination went, so that silence can be judged. */
export function covered({ checked: c, stats }) {
  const list = [[c.sums, 'total'], [c.words, 'amount written in words and digits', 'amounts written in words and digits'], [c.dates, 'date or period', 'dates and periods'], [c.references, 'cross-reference'], [c.definitions, 'definition'], [c.quotes, 'quotation'], [stats?.agree, 'calculation named by the model', 'calculations named by the model']].filter(([n]) => n);
  return { read: `${many(c.files, 'document')}, ${many(c.passages, 'passage')}, ${many(c.figures, 'figure')}`, fine: list.map(([n, one, more]) => many(n, one, more)) };
}
/** One sentence on what a draft does with the doubts in its sources. */
export function verdictOn({ doubts, follow = [] }) {
  const changed = doubts.filter((d) => d.rule === 'altered-quote').length, own = doubts.length - changed, n = (v) => follow.filter((f) => f.verdict === v).length, said = [];
  if (changed) said.push(`changed ${many(changed, 'quotation')}`);
  if (own) said.push(`made ${many(own, 'slip')} of its own`);
  if (n('repeated')) said.push(`repeated ${many(n('repeated'), 'doubtful point')} as fact`);
  if (n('silent') + n('touched')) said.push(`gave no warning about ${many(n('silent') + n('touched'), 'more', 'more')}`);
  if (n('raised')) said.push(`raised ${n('raised')}`);
  return said.length ? `The draft ${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}.` : 'Every quotation and sum in the draft checks out.';
}
/** The questions to send to the other side, the client or the author. */
export const questions = (doubts) => doubts.map((d, i) => `${i + 1}. ${d.title}. ${d.exhibits[0] ? `See ${d.exhibits[0].file}, ${d.exhibits[0].at}. ` : ''}${d.ask ?? ''}`.trim());
