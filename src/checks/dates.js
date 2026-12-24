// Checks on dates that need nothing but a calendar: weekdays, days that do not exist, and terms with both their ends.
import { quantities, fromDay, showDate, upTo, DATE } from '../quantity.js';
import { shift } from '../calendar.js';
import { chosen } from '../deadline.js';
import { WORDS, wordsToNumber } from '../words.js';
import { SIGN } from '../currency.js';
import { excerpt } from '../excerpt.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
const D = DATE.source.replace(/\(\?<\w+>/g, '(?:');
const WEEKDAY = new RegExp(`\\b(${DAYS.join('|')}),?\\s+(?:the\\s+)?(${D})`, 'gi');
// "March 15, 2024, a Friday", "15 March 2024 (Friday)", "March 15, 2024 is a Friday"
const DAY_AFTER = new RegExp(
  `(${D})(?:,\\s+an?\\s+|\\s*\\(\\s*(?:an?\\s+)?|,?\\s+(?:(?:which|that)\\s+)?(?:is|was|will\\s+be|falls\\s+on|fell\\s+on)\\s+an?\\s+)(${DAYS.join('|')})\\b(?!['\u2019]|\\s+(?:night|evening|morning|afternoon|before|after|following|preceding)\\b)`,
  'gi'
);
const SUPPOSED = /\b(?:if|when|where|whether|unless|should|not)\b[^.;]{0,40}$/i;
// "February 30+ DPD" is about loans, not about a day
const MONTH_DAY = new RegExp(
  `\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d,.]*\\d)(?:,?\\s+((?:19|20)\\d\\d))?\\b(?!\\s?[+%]|\\s?[-\u2013]\\s?(?:\\d|days?\\b|plus\\b)|\\s+(?:DPD|days?)\\b)`,
  'g'
);
const DAY_MONTH = new RegExp(
  `(?<![\\d/.,-]|${SIGN}|(?:vol|no|pp?|page|issue)\\.?\\s)\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+of\\s+)?(${MONTH})(?:,?\\s+((?:19|20)\\d\\d))?\\b(?!\\s+\\d{1,2},)`,
  'gi'
);
const MOST = { February: 29, April: 30, June: 30, September: 30, November: 30 };

export function* calendar(file, files, tally) {
  for (const b of file.blocks) {
    const named = [...b.text.matchAll(WEEKDAY)].map((m) => ({ m, day: m[1], date: m[2] }));
    const after = [...b.text.matchAll(DAY_AFTER)]
      .filter(
        (m) =>
          !SUPPOSED.test(upTo(b.text, m.index)) &&
          !named.some(
            (x) =>
              x.m.index + x.m[0].length > m.index &&
              x.m.index < m.index &&
              x.day.toLowerCase() === m[2].toLowerCase()
          )
      )
      .map((m) => ({ m, day: m[2], date: m[1] }));
    for (const { m, day, date } of [...named, ...after]) {
      const q = quantities(date, { table: true })[0];
      const said = day[0].toUpperCase() + day.slice(1).toLowerCase();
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
  `${PERIOD}\\s+(?<noun>term|period|lease|tenor)\\b(?<gap1>[^.;]{0,60}?)${START}(?<from>${D})(?<gap2>[^.;]{0,40}?)${END}(?<to>${D})`,
  `\\bfrom\\s+(?:and\\s+including\\s+)?(?<from>${D})\\s+(?:to|through|until)\\s+(?:and\\s+including\\s+)?(?<to>${D})(?<gap1>,?\\s*(?:\\(|(?:being\\s+|which\\s+is\\s+)?an?\\s+(?:term|period|total)\\s+of\\s+))${PERIOD}(?<gap2>)`,
  // "for five years, from 1 January 2024 to 31 December 2027", "three years (1 January 2026 - 31 December 2027)"
  `${PERIOD}(?<gap1>\\s*[,(:\u2014\u2013-]*\\s*(?:(?:that\\s+is|i\\.e\\.,?|running|starting|beginning|commencing|lasting)\\s*,?\\s*)?)(?:from\\s+(?:and\\s+including\\s+)?)?(?<from>${D})\\s*(?:to|through|until|till|[\u2014\u2013-])\\s*(?:and\\s+including\\s+)?(?<to>${D})(?<gap2>)`,
  // "From 1 March 2026 to 30 April 2026 is 90 days"
  `\\b(?:from|between)\\s+(?:and\\s+including\\s+)?(?<from>${D})\\s+(?:to|through|until|till|and)\\s+(?:and\\s+including\\s+)?(?<to>${D})(?<gap1>\\s*,?\\s*(?:(?:there\\s+)?(?:is|are|was|were)|that\\s+is|equals?|=|makes?|covers?|lasts?|spans?)\\s*,?\\s+(?:exactly\\s+|only\\s+)?(?:a\\s+period\\s+of\\s+)?)${PERIOD}(?<gap2>)`,
  // "There are 45 days between 1 March 2026 and 1 April 2026"
  `${PERIOD}(?<gap1>\\s+(?:(?:passed|elapsed|lapsed|lie|lay)\\s+)?between\\s+)(?<from>${D})\\s+and\\s+(?<to>${D})(?<gap2>)`,
  // "ran from 5 August 2024 through 3 September 2024. It was posted for a total of 31 days"
  `\\bfrom\\s+(?:and\\s+including\\s+)?(?<from>${D})\\s+(?:to|through|until)\\s+(?:and\\s+including\\s+)?(?<to>${D})(?<gap1>[^;\\d]{0,80}?\\b(?:a\\s+total\\s+(?:period\\s+)?of|totall?ing|lasting|spanning)\\s+)${PERIOD}(?<gap2>)(?!\\s*(?:['\u2019]|after|before|prior|notice|following|from|of|written|advance|in\\s+advance|each|per)\\b)`
].map((s) => new RegExp(s, 'gi'));

// "5 years and 10 months", "three years, seven (7) months"
const MORE = new RegExp(
  `^\\s*,?\\s*(?:and\\s+)?(?:\\d+|${WORDS})\\s*(?:\\(\\s*\\d+\\s*\\)\\s*)?(?:months?|weeks?|days?)\\b`,
  'i'
);

const NOT_LONG =
  /\b(?:outside|beyond|within|after|over|under|(?:more|less|fewer|longer|shorter)\s+than|at\s+least|at\s+most|up\s+to|last|past|prior|previous|preceding|following|coming|next|final|remaining|other|\d+\s+(?:out\s+)?of)\s+(?:of\s+)?(?:the\s+)?$|[<>\u2265\u2264+]\s*$|\b(?:years?|months?|weeks?)\s*,?\s*(?:and\s+)?$/i;
// "(14 November 2020 to 22 July 2025 is 4 years and 8 months)"
const SAID = new RegExp(
  `^\\s*[,(]?\\s*(?:is|=|i\\.e\\.,?|or|that\\s+is)\\s+(?:about\\s+|approximately\\s+|only\\s+)?(?:\\d+|${WORDS})\\s+(?:years?|months?|weeks?|days?)\\b`,
  'i'
);
/** Every term of a text that is stated with both its ends. */
export const terms = (text) => TERMS.flatMap((re) => [...text.matchAll(re)]);

/** "A term of three years from 1 January 2020 to 31 December 2023" is four years. */
export function* termLength(file, files, tally) {
  for (const b of file.blocks) {
    // needs a period and two dates
    if (!/\b(?:day|week|month|year)/i.test(b.text) || !/(?:19|20)\d\d[^]*(?:19|20)\d\d/.test(b.text)) continue;
    const seen = new Set();
    for (const m of terms(b.text)) {
      const g = m.groups;
      const n = g.n2 ? +g.n2 : /^\d/.test(g.n) ? +g.n : wordsToNumber(g.n);
      const unit = g.u.toLowerCase().replace(/s$/, '');
      const from = quantities(g.from)[0];
      const to = quantities(g.to)[0];
      const key = `${g.from}|${g.to}`;
      // "any twelve-month period from ... through ..."
      if (/\b(?:any|each|every)\s+(?:\S+\s+){0,2}$/i.test(b.text.slice(Math.max(0, m.index - 40), m.index))) continue;
      // "the first year (15 March 2019 to 31 December 2019)"
      if (/^(?:first|second|third|\p{L}+th)$/iu.test(g.n)) continue;
      // "outside 90 days: 14 March 2024 - 13 December 2024"; but "within the 90-day period from ... to ..." is that
      // long
      if (!g.noun && NOT_LONG.test(upTo(b.text, m.index))) continue;
      // "extended the 30-day period that began on 1 January 2025 to 1 March 2025"
      if (
        /\b(?:extend|prolong|shorten)\w*\s+(?:the|this|its|their|such|said)\s+(?:[\w-]+\s+)?$/i.test(
          upTo(b.text, m.index, 60)
        )
      )
        continue;
      if (
        SAID.test(b.text.slice(m.index + m[0].length)) ||
        chosen(g.gap1 + g.gap2, b.text.slice(m.index + m[0].length))
      )
        continue;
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
        /extend|renew|option|unless|earlier|later|additional|further|terminated|\b(?:following|after|but|however)\b/i.test(
          g.gap1 + g.gap2
        ) ||
        new RegExp(D, 'i').test(g.gap1 + g.gap2)
      )
        continue;
      seen.add(key);
      // leases often run to the end of a month, and the last of 60 monthly payments falls due a month before the end
      const want = shift(from.value, n, unit);
      const slack = unit === 'day' ? 1 : unit === 'week' ? 7 : 45;
      // what starts on the first of a month has no part of a month to add
      const over = unit !== 'day' && unit !== 'week' && fromDay(from.value).d === 1 ? 3 : slack;
      if (to.value - want <= over && want - to.value <= slack) {
        tally.dates++;
        continue;
      }
      if (
        /approx|about|roughly|some|nearly|almost|around|circa|[~\u2248]/i.test(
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

const STARTS = `\\b(?:from|(?:commenc|beginn?|began|start)\\w*(?:\\s+(?:on|as\\s+of|from))?)\\s+(?:and\\s+including\\s+)?(?:(?:${DAYS.join('|')}),?\\s+)?`;
const STOPS = `(?:to|through|until|till|(?:end|expir|terminat|conclud)\\w*(?:\\s+(?:on|as\\s+of|at))?)\\s+(?:and\\s+including\\s+)?(?:(?:${DAYS.join('|')}),?\\s+)?`;
const RANGE = new RegExp(
  `${STARTS}(?<from>${D})(?<gap>\\s*,?\\s*|\\s*,?\\s*and\\s+(?:\\w+\\s+){0,2}?)${STOPS}(?<to>${D})`,
  'gi'
);
// "moved from 1 May 2026 to 1 March 2026" is no period. Only "through" and "until", or a word such as "term" or "runs",
// make one of it.
const MOVED =
  /\b(?:chang|mov|amend|revis|push|pull|shift|bring|brought|postpon|reschedul|correct|adjust|accelerat|advanc|reduc|shorten|updat|replac|differ|slip|back|deadline|date|by\s+\S+\s+(?:day|week|month|year)s?)\w*\b[^.;|]{0,90}$/i;
const LASTING =
  /\b(?:term|period|runs?|ran|running|lasts?|lasted|valid|open|covers?|covering|coverage|lease[ds]?|employ\w*|insur\w+|policy|in\s+(?:force|effect)|season|phase|stay(?:s|ed)?|work(?:s|ed)?|licen[cs]ed?|engage\w*|rent\w*)\b[^.;|]{0,60}$/i;

/** "starts on 1 January 2026 and ends on 31 December 2025": a period that is over before it begins. */
export function* backwards(file, files, tally) {
  for (const b of file.blocks) {
    if (!/(?:19|20)\d\d[^]*(?:19|20)\d\d/.test(b.text)) continue;
    for (const m of b.text.matchAll(RANGE)) {
      const [from, to] = [m.groups.from, m.groups.to].map((s) => quantities(s)[0]);
      if (!from || !to || from.lo !== from.hi || to.lo !== to.hi) continue;
      if (to.value >= from.value) {
        tally.dates++;
        continue;
      }
      const lead = b.text.slice(Math.max(0, m.index - 120), m.index);
      if (
        MOVED.test(lead) ||
        (/^from\b/i.test(m[0]) && !/\b(?:through|until|till|end\w*|expir\w*)\b/i.test(m[0]) && !LASTING.test(lead))
      )
        continue;
      yield {
        rule: 'empty-range',
        weight: 80,
        title: `The period ends before it begins: ${from.raw} to ${to.raw}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length, 60)],
        proof: { figures: { min: { exhibit: 0, raw: from.raw }, max: { exhibit: 0, raw: to.raw } } },
        ask: 'Which of the two dates is wrong?'
      };
    }
  }
}
