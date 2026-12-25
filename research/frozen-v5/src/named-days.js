// The days a text names: "14 July 2025", "14 July" without a year, and "Monday" alone.
import { quantities, day, daysIn, fromDay } from './quantity.js';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec';
const ORDER = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
// "14 July" and "July 14", but not "July 2025", "July 14, 2025" or "July 14-16"
const NO_YEAR = new RegExp(
  `\\b(?:(?<m>${MONTHS})\\.?\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?|(?<![\\d.,$€£₹/-])(?<d2>\\d{1,2})(?:st|nd|rd|th)?\\s+(?:(?:day\\s+)?of\\s+)?(?<m2>${MONTHS}))\\b(?!\\.?,?\\s*\\d|\\s?[-\\u2013/%]\\s?\\d)`,
  'g'
);
const WEEKDAY = new RegExp(`\\b(${WEEKDAYS.join('|')})\\b(?!['\\u2019]s\\b)`, 'g');

/**
 * Every day a text names, in order. A full date has a `value`, one without a year has `m` and `d`, a weekday alone has
 * only `weekday`.
 */
export function namedDays(text) {
  const out = quantities(text).filter((q) => q.kind === 'date');
  const taken = (from, to) => out.some((d) => d.start < to && from < d.end);
  for (const m of text.matchAll(NO_YEAR)) {
    const g = m.groups;
    const [month, d] = [ORDER.indexOf((g.m ?? g.m2).slice(0, 3).toLowerCase()) + 1, +(g.d ?? g.d2)];
    if (d >= 1 && d <= daysIn(2024, month) && !taken(m.index, m.index + m[0].length))
      out.push({ kind: 'date', raw: m[0], start: m.index, end: m.index + m[0].length, m: month, d });
  }
  for (const m of text.matchAll(WEEKDAY)) {
    const weekday = WEEKDAYS.indexOf(m[1]);
    const end = m.index + m[1].length;
    const date = out.find((d) => d.start > end && /^,?\s+(?:the\s+)?$/.test(text.slice(end, d.start)));
    if (date) date.weekday = weekday;
    else out.push({ kind: 'weekday', raw: m[1], start: m.index, end, weekday });
  }
  return out.sort((a, b) => a.start - b.start);
}

const within = (y, x) => (x.d <= daysIn(y, x.m) ? [day(y, x.m, x.d)] : []);
const around = (y, x) => [y - 1, y, y + 1].flatMap((k) => within(k, x));
const closest = (list, to) => list.sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];
const EVERY = Array.from({ length: 28 }, (_, i) => 2010 + i);

/**
 * The pairs of days that two dates can stand for. `lead` says where the period leads that starts on a given day. A date
 * without a year gets the year that fits the other date best. When neither has a year, a common year and a leap year
 * are tried, or the years in which the weekdays are right.
 */
export function inYears(from, to, lead, business) {
  const end = (a) => [a, to.value ?? closest(around(fromDay(lead(a)).y, to), lead(a))];
  if (from.value !== undefined) return [end(from.value)];
  if (to.value !== undefined) {
    const back = 2 * to.value - lead(to.value);
    return [[closest([...around(fromDay(to.value).y, from), ...around(fromDay(back).y, from)], back), to.value]];
  }
  const named = from.weekday !== undefined || to.weekday !== undefined;
  if (business && !named) return [];
  const right = (v, x) => x.weekday === undefined || fromDay(v).w === x.weekday;
  const pairs = (named ? EVERY : [2025, 2024]).flatMap((y) => within(y, from)).map(end);
  return pairs.filter(([a, b]) => right(a, from) && right(b, to));
}
