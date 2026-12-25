// Deadlines and waiting periods: "10 business days before 1 April", "within 30 days of signing". The day they are
// counted from stands in the same sentence, or the paper names it elsewhere.
import { quantities, showDate } from '../quantity.js';
import { deadlines, daysApart } from '../deadline.js';
import { events, oneDate, countedFrom } from '../events.js';
import { excerpt } from '../excerpt.js';
import { terms } from './dates.js';
import { LONGEST, brief, reads, paragraphs, runs, known, remember } from './passage.js';

/** Deadlines that a sentence works out itself, counted again. */
export function* countedDays(file, files, tally) {
  for (const b of file.blocks)
    for (const e of deadlines(b.text)) {
      remember(tally, file, b, e.to);
      if (e.ok && !e.holiday) {
        tally.dates++;
        continue;
      }
      if (isTerm(b, e)) continue;
      yield counted(file, b, e);
    }
}

/** A period and its two days in a few plain sentences: "The term is five years. It starts on ... and ends on ..." */
export function* plainDays(file, files, tally) {
  const short = brief(file);
  for (const b of paragraphs(file))
    for (const e of spans(b, short)) {
      if (known(tally, file, b, e.to) || known(tally, file, b, e.from) || isTerm(b, e)) continue;
      if (e.ok && !e.holiday) tally.dates++;
      else yield counted(file, b, e);
    }
}
/** The periods with their two days in a paragraph. A short text is read as a whole, too. */
function* spans(b, short) {
  const t = b.text;
  if (!/(?:day|week|month|year)/i.test(t)) return;
  const own = [...runs(b, 1)];
  if (t.length <= LONGEST && (short || (!own.length && reads(b)))) own.unshift([0, t.length]);
  const seen = new Set();
  for (const [from, to] of own)
    for (const e of daysApart(t.slice(from, to), `${t.slice(0, from)}\n${t.slice(to)}`)) {
      if (seen.has(from + e.to.start)) continue;
      seen.add(from + e.to.start);
      const day = (d) => ({ ...d, start: d.start + from, end: d.end + from });
      const [start, end] = [e.start + from, e.end + from];
      const passage = to - from < t.length && [from, to];
      yield { ...e, from: day(e.from), to: day(e.to), period: e.period.map((at) => at + from), start, end, passage };
    }
}

/** A term that names both its ends is the business of termLength. */
const isTerm = (b, e) =>
  terms(b.text).some((m) => [e.from, e.to].every((d) => m.index <= d.start && d.end <= m.index + m[0].length));

function counted(file, b, e) {
  const quote = e.passage ? excerpt(file, b, ...e.passage, 0) : excerpt(file, b, e.start, e.end, 80);
  const move = quote.mark[0][0] - (e.passage ? e.passage[0] : e.start);
  const sure = e.certain && !e.holiday;
  quote.mark = [[e.to.start, e.to.end, 1], [...e.period, 2], [e.from.start, e.from.end, 2]].map(([a, z, part]) => [
    a + move,
    z + move,
    part
  ]);
  return {
    rule: sure ? 'deadline' : 'time-limit',
    weight: e.holiday ? 55 : 86,
    title: e.title,
    exhibits: [quote],
    proof: { working: e.shown },
    ...(!sure &&
      {
        premise: e.holiday
          ? 'Federal holidays of the United States are not business days here.'
          : e.relation === 'is'
            ? 'The date is meant to be the end of the period named beside it.'
            : 'The period and the two dates speak of the same event.'
      }),
    ask: e.relation === 'is' ? 'Which date counts, and does anybody rely on the other one?' : 'Was the time limit kept?'
  };
}

/**
 * Deadlines counted from a day that the paper names elsewhere: "150 days after the Petition Date (August 14, 2025)".
 */
export function* countedFromNames(file, files, tally) {
  const found = new Map();
  for (const d of fromNames(file, tally)) found.set(d.title, [...(found.get(d.title) ?? []), d]);
  // the same wrong date often stands in several clauses
  for (const [d, ...rest] of found.values()) {
    const more = rest.filter((x, i) => ![d, ...rest.slice(0, i)].some((y) => y.exhibits[0].at === x.exhibits[0].at));
    yield {
      ...d,
      ...(more.length &&
        {
          note: `The same date stands in ${more.length} more place${more.length > 1 ? 's' : ''}: ${more.map((x) => x.exhibits[0].at).join(', ')}.`,
          others: more.map(({ title, exhibits, proof }) => ({ title, exhibits, proof }))
        })
    };
  }
}
function* fromNames(file, tally) {
  let days;
  let dated;
  for (const b of file.blocks) {
    if (!/\b(?:day|week|month|year)s?\b|\banniversary\b/i.test(b.text) || !/\d|day\b/.test(b.text)) continue;
    days ??= [...events(file)].filter(([name]) => oneDate(file, name)).map(([name, [x]]) => ({ ...x, name }));
    for (const x of days) {
      if (!b.text.includes(x.name)) continue;
      for (const e of countedFrom(b.text, x.name, x.date)) {
        remember(tally, file, b, e.to);
        if (e.ok && !e.holiday) {
          tally.dates++;
          continue;
        }
        // "within 24 months of the Effective Date, to be certified by 14 February 2027": a later date of its own
        if (e.relation === 'max') continue;
        const quote = excerpt(file, b, e.start, e.end, 80);
        const move = quote.mark[0][0] - e.start;
        quote.mark = [[e.to.start, e.to.end, 1], [...e.period, 2], [e.from.start, e.from.end, 2]].map(
          ([a, z, part]) => [a + move, z + move, part]
        );
        const day = quantities(x.date)[0];
        const name = e.from.raw.trim();
        // counted from another day of the paper it would be right: perhaps the name stands for that one here
        dated ??= new Set(
          file.blocks.flatMap((y) => quantities(y.text).filter((q) => q.kind === 'date').map((q) => q.raw))
        );
        const right = (date) => countedFrom(b.text, x.name, date).some((o) => o.ok && o.to.start === e.to.start);
        yield {
          rule: 'named-day',
          weight: e.holiday ? 55 : 84,
          loose: !e.holiday && [...dated].some(right),
          title: day ? e.title.replace(showDate(day.value), `${name} (${showDate(day.value)})`) : e.title,
          exhibits: [quote, excerpt(file, x.block, x.start, x.end, 40)],
          proof: { name: x.name, date: x.date, working: e.shown },
          premise: `The day it counts from is the one in the second passage, ${x.date}.`,
          ask: e.relation === 'is'
            ? 'Which date counts, and does anybody rely on the other one?'
            : 'Was the time limit kept?'
        };
      }
    }
  }
}
