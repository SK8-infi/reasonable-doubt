// Counting days the way lawyers do: calendar days, business days, and a last day that moves when it falls on a weekend
// or a holiday.
import { day, fromDay, daysIn } from './quantity.js';

/** Adds days, weeks, months or years to a date. 31 January plus one month is the last day of February. */
export function shift(n, count, unit) {
  if (unit === 'day' || unit === 'week') return n + count * (unit === 'week' ? 7 : 1);
  const { y, m, d } = fromDay(n);
  const k = y * 12 + m - 1 + count * (unit === 'year' ? 12 : 1);
  const yy = Math.floor(k / 12);
  const mm = (k % 12) + 1;
  return day(yy, mm, Math.min(d, daysIn(yy, mm)));
}

const nth = (y, m, weekday, k) => {
  const first = fromDay(day(y, m, 1)).w;
  return day(y, m, 1 + ((weekday - first + 7) % 7) + 7 * (k - 1));
};
const lastMonday = (y, m) => {
  const n = day(y, m, daysIn(y, m));
  return n - ((fromDay(n).w + 6) % 7);
};
const cache = new Map();
/** The federal holidays of the United States, on the day they are observed. */
export function holidays(y) {
  if (cache.has(y)) return cache.get(y);
  const observed = (n) => n + ({ 6: -1, 0: 1 }[fromDay(n).w] ?? 0);
  const set = new Set([
    observed(day(y, 1, 1)),
    observed(day(y + 1, 1, 1)),
    nth(y, 1, 1, 3),
    nth(y, 2, 1, 3),
    lastMonday(y, 5),
    ...(y > 2020 ? [observed(day(y, 6, 19))] : []),
    observed(day(y, 7, 4)),
    nth(y, 9, 1, 1),
    nth(y, 10, 1, 2),
    observed(day(y, 11, 11)),
    nth(y, 11, 4, 4),
    observed(day(y, 12, 25))
  ]);
  cache.set(y, set);
  return set;
}
const weekend = (n) => [0, 6].includes(fromDay(n).w);
const closed = (n) => weekend(n) || holidays(fromDay(n).y).has(n);

/** The first and the last date that `count` days, weeks, months or years from a date can reasonably mean. */
export function reach(from, count, unit, business) {
  const step = Math.sign(count) || 1;
  if (business) {
    const walk = (off) => {
      let n = from;
      for (let left = Math.abs(count); left > 0;) {
        n += step;
        if (!off(n)) left--;
      }
      return n;
    };
    // Holidays differ from place to place, so one more day is allowed at each end.
    const a = walk(weekend);
    const b = walk(closed);
    const ends = [a - 1, a + 1, b - 1, b + 1];
    return { want: b, plain: a, lo: Math.min(...ends), hi: Math.max(...ends) };
  }
  const want = shift(from, count, unit);
  const roll = (s) => {
    let n = want;
    while (closed(n)) n += s;
    return n;
  };
  return { want, lo: step < 0 ? Math.min(want - 1, roll(-1)) : want - 1, hi: Math.max(want + 1, roll(1)) };
}
