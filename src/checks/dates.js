// Checks on dates that need nothing but a calendar.
import { quantities, fromDay, showDate, DATE } from '../quantity.js';
import { shift } from '../calendar.js';
import { deadlines } from '../deadline.js';
import { WORDS, wordsToNumber } from '../words.js';
import { excerpt } from '../excerpt.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
const D = DATE.source.replace(/\(\?<\w+>/g, '(?:');
const WEEKDAY = new RegExp(`\\b(${DAYS.join('|')}),?\\s+(?:the\\s+)?(${D})`, 'gi');
// "February 30+ DPD" is about loans, not about a day
const MONTH_DAY = new RegExp(
  `\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d,.]*\\d)(?:,?\\s+((?:19|20)\\d\\d))?\\b(?!\\s?[+%]|\\s?[-\u2013]\\s?(?:\\d|days?\\b|plus\\b)|\\s+(?:DPD|days?)\\b)`,
  'g'
);
const DAY_MONTH = new RegExp(
  `(?<![\\d/.,$€£₹-]|(?:vol|no|pp?|page|issue)\\.?\\s)\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+of\\s+)?(${MONTH})(?:,?\\s+((?:19|20)\\d\\d))?\\b(?!\\s+\\d{1,2},)`,
  'gi'
);
const MOST = { February: 29, April: 30, June: 30, September: 30, November: 30 };

export function* calendar(file, files, tally) {
  for (const b of file.blocks) {
    for (const m of b.text.matchAll(WEEKDAY)) {
      const q = quantities(m[2], { table: true })[0];
      const said = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
      if (!q || q.kind !== 'date' || q.lo !== q.hi) continue;
      if (DAYS[fromDay(q.value).w] === said) {
        tally.dates++;
        continue;
      }
      yield {
        rule: 'weekday',
        weight: 60,
        title: `${q.raw} was not a ${said}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
        proof: { weekday: said, figures: { date: { exhibit: 0, raw: q.raw } } },
        ask: 'Is the day right, or the date?'
      };
    }
    const written = [...b.text.matchAll(MONTH_DAY)].map((m) => ({ m, name: m[1], d: +m[2], y: m[3] }));
    const other = [...b.text.matchAll(DAY_MONTH)]
      .filter((m) => /^[A-Z]/.test(m[2]))
      .map((m) => ({ m, name: m[2], d: +m[1], y: m[3], first: true }));
    for (const { m, name, d, y, first } of [...written, ...other]) {
      const most = name === 'February' && y && !(+y % 4 === 0 && (+y % 100 || +y % 400 === 0)) ? 28 : MOST[name] ?? 31;
      if (d <= most || d > 39) continue;
      yield {
        rule: 'no-such-date',
        weight: 70,
        title: `There is no ${first ? `${d} ${name}` : `${name} ${d}`}${y ? ` in ${y}` : ''}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
        proof: { date: first ? `${d} ${name}${y ? ` ${y}` : ''}` : `${name} ${d}${y ? `, ${y}` : ''}` },
        ask: 'What date was meant?'
      };
    }
  }
}

const PERIOD = `(?<![\\d.,])(?<n>\\d{1,3}|${WORDS})(?:\\s*\\(\\s*(?<n2>\\d{1,3})\\s*\\))?[\\s-]+(?:calendar\\s+|consecutive\\s+)?(?<u>days?|weeks?|months?|years?)\\b`;
const START =
  '\\b(?:commenc|beginn?|began|start|from|effective)\\w*\\s*(?:on|as\\s+of|from)?\\s*(?:and\\s+including\\s+)?';
const END =
  '\\b(?:end|expir|terminat|conclud|until|through|to)\\w*\\s*(?:on|at|as\\s+of)?\\s*(?:and\\s+including\\s+)?(?:midnight\\s+on\\s+|11:59\\s+p\\.?m\\.?\\s+on\\s+)?';
const LASTS =
  '\\b(?:continu|run|last|remain|extend|be|is|was)\\w*\\s+(?:in\\s+(?:full\\s+)?(?:force|effect)(?:\\s+and\\s+effect)?\\s+)?for\\s+(?:an?\\s+)?(?:(?:initial\\s+|fixed\\s+)?(?:term|period)\\s+of\\s+)?';
const TERMS = [
  `(?:term|period|duration|tenor)\\s+of\\s+(?:approximately\\s+)?${PERIOD}(?<gap1>[^.;]{0,90}?)${START}(?<from>${D})(?<gap2>[^.;]{0,90}?)${END}(?<to>${D})`,
  `${START}(?<from>${D})(?<gap1>[^.;]{0,60}?)${LASTS}${PERIOD}(?<gap2>[^.;]{0,60}?)${END}(?<to>${D})`,
  `${PERIOD}\\s+(?:term|period|lease|tenor)\\b(?<gap1>[^.;]{0,60}?)${START}(?<from>${D})(?<gap2>[^.;]{0,40}?)${END}(?<to>${D})`,
  `\\bfrom\\s+(?:and\\s+including\\s+)?(?<from>${D})\\s+(?:to|through|until)\\s+(?:and\\s+including\\s+)?(?<to>${D})(?<gap1>,?\\s*(?:\\(|(?:being\\s+|which\\s+is\\s+)?an?\\s+(?:term|period|total)\\s+of\\s+))${PERIOD}(?<gap2>)`,
  // "ran from 5 August 2024 through 3 September 2024. It was posted for a total of 31 days"
  `\\bfrom\\s+(?:and\\s+including\\s+)?(?<from>${D})\\s+(?:to|through|until)\\s+(?:and\\s+including\\s+)?(?<to>${D})(?<gap1>[^;\\d]{0,80}?\\b(?:a\\s+total\\s+(?:period\\s+)?of|totall?ing|lasting|spanning)\\s+)${PERIOD}(?<gap2>)(?!\\s*(?:['\u2019]|after|before|prior|notice|following|from|of|written|advance|in\\s+advance|each|per)\\b)`
].map((s) => new RegExp(s, 'gi'));

// "5 years and 10 months", "three years, seven (7) months"
const MORE = new RegExp(
  `^\\s*,?\\s*(?:and\\s+)?(?:\\d+|${WORDS})\\s*(?:\\(\\s*\\d+\\s*\\)\\s*)?(?:months?|weeks?|days?)\\b`,
  'i'
);

/** "A term of three years from 1 January 2020 to 31 December 2023" is four years. */
export function* termLength(file, files, tally) {
  for (const b of file.blocks) {
    // needs a period and two dates
    if (!/\b(?:day|week|month|year)/i.test(b.text) || !/(?:19|20)\d\d[^]*(?:19|20)\d\d/.test(b.text)) continue;
    const seen = new Set();
    for (const m of TERMS.flatMap((re) => [...b.text.matchAll(re)])) {
      const g = m.groups;
      const n = g.n2 ? +g.n2 : /^\d/.test(g.n) ? +g.n : wordsToNumber(g.n);
      const unit = g.u.toLowerCase().replace(/s$/, '');
      const from = quantities(g.from)[0];
      const to = quantities(g.to)[0];
      const key = `${g.from}|${g.to}`;
      // "any twelve-month period from ... through ..."
      if (/\b(?:any|each|every)\s+(?:\S+\s+){0,2}$/i.test(b.text.slice(Math.max(0, m.index - 40), m.index))) continue;
      // "(13 months remaining from 16 February 2025)"
      if (/^\s*(?:remain(?:s|ing)?|left|unexpired|to\s+go|to\s+run)\b/i.test(b.text.slice(m.index + m[0].length)))
        continue;
      if (
        !n ||
        !from ||
        !to ||
        seen.has(key) ||
        from.lo !== from.hi ||
        to.lo !== to.hi ||
        to.value <= from.value ||
        /^\s*,?\s*(?:and|plus)\s+(?:\S+\s+){0,3}?(?:years?|months?|weeks?|days?)\b|\bperiod\b/i.test(g.gap1) ||
        [g.gap1, g.gap2, b.text.slice(m.index + m[0].length, m.index + m[0].length + 40)].some((s) => MORE.test(s)) ||
        /\b(?:additional|further|another|years?,?\s+and|months?,?\s+and)\s+$/i.test(
          b.text.slice(Math.max(0, m.index + m[0].indexOf(g.n) - 24), m.index + m[0].indexOf(g.n))
        ) ||
        /extend|renew|option|unless|earlier|later|additional|further|\b(?:following|after)\b/i.test(g.gap1 + g.gap2) ||
        new RegExp(D, 'i').test(g.gap1 + g.gap2)
      )
        continue;
      seen.add(key);
      // leases often run to the end of a month
      const want = shift(from.value, n, unit);
      const slack = unit === 'day' ? 1 : unit === 'week' ? 7 : 45;
      if (Math.abs(to.value - want) <= slack) {
        tally.dates++;
        continue;
      }
      if (
        /approx|about|roughly|some|nearly|almost/i.test(
          b.text.slice(Math.max(0, m.index - 20), m.index + m[0].length)
        ) &&
        Math.abs(to.value - want) < 0.25 * (want - from.value)
      )
        continue;
      const [first, last] = [showDate(from.value), showDate(to.value)];
      const length = `${n} ${unit}${n === 1 ? '' : 's'}`;
      yield {
        rule: 'date-shift',
        weight: 85,
        loose: true,
        title: unit === 'day'
          ? `${first} to ${last} is ${to.value - from.value + 1} days, not ${n}`
          : `${length} from ${first} ends ${showDate(want - 1)}, not ${last}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length, 60)],
        proof: {
          slack,
          figures: {
            from: { exhibit: 0, raw: from.raw },
            to: { exhibit: 0, raw: to.raw },
            period: { exhibit: 0, raw: g.n2 ?? g.n }
          }
        },
        premise: 'The period and the two dates describe the same term.',
        ask: 'Which one is right, the length or the end date?'
      };
    }
  }
}

/** Deadlines and waiting periods that a sentence works out itself, counted again. */
export function* countedDays(file, files, tally) {
  for (const b of file.blocks)
    for (const e of deadlines(b.text)) {
      if (e.ok && !e.holiday) {
        tally.dates++;
        continue;
      }
      const quote = excerpt(file, b, e.start, e.end, 80);
      const move = quote.mark[0][0] - e.start;
      const sure = e.certain && !e.holiday;
      quote.mark = [[...[e.to.start, e.to.end], 1], [...e.period, 2], [e.from.start, e.from.end, 2]].map(
        ([a, z, part]) => [a + move, z + move, part]
      );
      yield {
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
        ask: e.relation === 'is'
          ? 'Which date counts, and does anybody rely on the other one?'
          : 'Was the time limit kept?'
      };
    }
}
