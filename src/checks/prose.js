// Arithmetic in sentences: working that is written out, rent by the year and by the month, prices times numbers.
// Shares, rates and changes are read in relations.js, wholes and their parts in parts.js.
import { equations } from '../equation.js';
import { excerpt } from '../excerpt.js';
import { figuresOf } from '../quantity.js';
import { bySentence, calculate, near, sum, remember } from './passage.js';
import { slipped } from './table/read.js';

/** "$2,560,000 ($1,360,000 + $940,000)": the page's own working does not give the page's own result. */
export function* writtenOut(file, files, tally) {
  for (const b of file.blocks)
    for (const e of equations(b.text)) {
      remember(tally, file, b, e.stated);
      if (e.ok) {
        tally.sums++;
        continue;
      }
      const quote = excerpt(file, b, e.start, e.end, 80);
      const [result] = e.shown.split(', not ');
      quote.mark = [e.stated, ...e.parts].map((q, i) => [
        q.start - e.start + quote.mark[0][0],
        q.end - e.start + quote.mark[0][0],
        i ? 2 : 1
      ]);
      yield {
        rule: 'equation',
        weight: e.share < 0.002 ? 40 : 88,
        loose: e.share > 0.2 && !slipped(e.stated, e.value),
        title: `${result.replace(' = ', ' is ')}, not ${e.stated.raw.trim()}`,
        exhibits: [quote],
        proof: { working: e.shown },
        ask: 'Which figure is wrong, the result or a part of the working?'
      };
    }
}

// Words that make two figures different things: a first or last payment of another size, extra charges, an increase.
const OTHER =
  /\bnew\s+money\b|\b(?:plus|less|except|exclud\w+|includ\w+|increas\w+|escalat\w+|adjust\w+|thereafter|followed|first|initial|final|last|balloon|remain\w+|balance|deposit|down\s?payment|interest|pro.?rat\w*|abat\w+|free|net\s+of|discount|premium|additional|respectively|minimum|maximum|up\s+to|not\s+(?:to\s+)?exceed|greater|lesser|higher|lower|whichever|at\s+least|partial|portion|commission|tax\w*|begin\w*|commenc\w*\s+on|compound\w*|grow\w*|year\s+\d+|average)\b|;/i;
const YEARLY = [
  /\bannual\s+(?:[\w-]+\s+){0,4}(?:of|is|at|to|be|equals|:)\s*$/i,
  /^\s*(?:[\w-]+\s+){0,2}?(?:per\s+(?:lease\s+|calendar\s+)?(?:year|annum)|a\s+year|annually|yearly|\/\s?(?:yr|year|annum))\b/i
];
const MONTHLY = [
  /\bmonthly\s+(?:[\w-]+\s+){0,3}(?:of|is|at|to|be|equals|:)\s*$/i,
  /^\s*(?:[\w-]+\s+){0,2}?(?:(?:per|each|a)\s+(?:calendar\s+)?month|monthly|\/\s?mo(?:nth)?)\b/i
];
// "/year, payable in equal monthly installments of"
const UNIT = /^\s*(?:per|a|each|\/)\s?(?:lease\s+|calendar\s+)?(?:year|yr|annum|month|mo)\b/i;
// "$68,000/month in lease payments"
const OF_WHAT = /^\s*(?:in|for|as|of)\s+[^.,;]{3,30}/i;
const PAID =
  /\b(?:payable|paid|due|in|by|of|or|and|to|is|are|the|an?|equal|each|per|annual(?:ly|ized)?|yearly|year|monthly|months?|twelve|installments?|instalments?|payments?|base|rent|which|equals)\b/gi;
const UNITS =
  /^\s*(?:[\w-]+\s+){0,4}?(?:shares|units|adss?|warrants|options|notes|square\s+feet|sq\.?\s?ft|hours|acres|barrels|tons|licen[cs]es|seats|pieces)\b/i;
const EACH =
  /^\s*(?:\/|(?:per|each|a|for\s+each)\s+)\s*(?:[\w-]+\s+){0,2}?(?:share|unit|ads|warrant|option|note|square\s+foot|sq\.?\s?ft|hour|acre|barrel|ton|licen[cs]e|seat|piece)\b/i;

/** Rent, fees and prices that a sentence states in two ways. */
export function* sentenceArithmetic(file, files, tally) {
  for (const b of file.blocks) {
    if (b.cells || !/\b(?:month|installment|instalment|per\s+\w+|aggregate|total)|%\s+of\b/i.test(b.text)) continue;
    const all = figuresOf(b).filter((x) => x.kind !== 'date');
    if (all.length < 2) continue;
    for (const [from, to, q] of bySentence(b.text, all)) {
      const money = q.filter((x) => x.kind === 'money');
      if (q.length < 2 || !money.length) continue;
      const pre = (x) => b.text.slice(Math.max(from, x.start - 70), x.start);
      const post = (x) => b.text.slice(x.end, Math.min(to, x.end + 60));
      const text = (x, y) => b.text.slice(Math.min(x.end, y.end), Math.max(x.start, y.start));
      const check = function* (stated, formula, parts, whole, premise) {
        const value = calculate(formula, parts);
        if (near(value, stated.value)) {
          remember(tally, file, b, stated);
          tally.sums++;
          return;
        }
        // too far apart to be meant as one amount
        if (Math.abs(value - stated.value) > 0.35 * Math.abs(stated.value)) return;
        remember(tally, file, b, stated);
        yield sum(file, b, stated, formula, parts, whole, premise);
      };
      // "$120,000 per year, payable in equal monthly installments of $10,500"
      for (const [i, x] of money.entries()) {
        const y = money[i + 1];
        if (!y || y.start - x.end > 150 || OTHER.test(text(x, y)) || OTHER.test(post(y).slice(0, 40))) continue;
        const is = (z, [before, after]) => after.test(post(z)) || before.test(pre(z));
        const [year, month] = is(x, YEARLY) && !is(x, MONTHLY) && is(y, MONTHLY)
          ? [x, y]
          : is(x, MONTHLY) && !is(x, YEARLY) && is(y, YEARLY)
            ? [y, x]
            : [];
        // another figure of the passage is its yearly or monthly amount
        const paired = (a, k) =>
          all.some((z) => z !== year && z !== month && z.kind === 'money' && near(z.value, a.value * k));
        // "$9.99 per month or $89.99 per year" are two prices to choose from
        // and "$1,500/month car allowance, $15,000/year club fees" are two things
        const off = year && Math.abs(12 * month.value - year.value) / year.value;
        const between = text(x, y).replace(UNIT, '');
        const choice =
          (/\bor\b/i.test(between) && off > 0.1) ||
          ((b.cell >= 0 || (off > 0.03 && /\band\b/i.test(between))) &&
            /\p{L}{3}/u.test(`${between} ${post(y).replace(UNIT, '').match(OF_WHAT)?.[0] ?? ''}`.replace(PAID, '')));
        // a month of 30 days and a year of 365, both at the same daily rate
        const byDay = year && Math.abs(year.value / month.value / (365 / 30) - 1) < 5e-4;
        if (
          year &&
          !choice &&
          !byDay &&
          year.value / month.value > 9 &&
          year.value / month.value < 15 &&
          !paired(year, 1 / 12) &&
          !paired(month, 12)
        )
          yield* check(
            year,
            '12*b',
            { b: month },
            [],
            'Both figures state the same payment, by the year and by the month.'
          );
      }
      // "1,000,000 shares at $2.00 per share for an aggregate of $3,000,000"
      const counts = q.filter((z) => z.kind === 'number' && z.value >= 10 && UNITS.test(post(z)));
      const prices = money.filter((z) => EACH.test(post(z)));
      const totals = money.filter(
        (z) => !prices.includes(z) && /\b(?:aggregate|total|gross\s+proceeds)\b[^$]{0,50}$/i.test(pre(z))
      );
      if (
        counts.length === 1 &&
        prices.length === 1 &&
        totals.length === 1 &&
        money.length === 2 &&
        !OTHER.test(b.text.slice(from, to).replace(/;(?:\s*(?:and|or))?\s*$/i, ''))
      )
        yield* check(
          totals[0],
          'b*c',
          { b: counts[0], c: prices[0] },
          ['b'],
          'The total is the price times the number.'
        );
    }
  }
}
