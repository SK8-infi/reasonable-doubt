// How the figures of one sentence depend on each other, when the sentence says it in words: a share of an amount, a
// number of equal payments, a rate and a time, a rise from one figure to another, a price with its tax.
//
// Each form is written for a sentence whose figures are taken out: "<%0> of the price of <$1>, which is <$2>".
import { quantities, show } from '../quantity.js';
import { evaluate } from '../kernel.js';
import { excerpt } from '../excerpt.js';
import { amounts } from '../amounts.js';
import { sentences, skeleton, figuresOf, near, rounded, apart, oneCurrency, sum } from './passage.js';

const fig = (kinds, name) => `<[${kinds}](?<${name}>\\d+)>`;
const ROUGHLY = '(?:approximately |about |roughly |exactly |only |just |an? |the )?';
const TOTAL =
  '(?:(?:for|in|making|giving|with|at) )?(?:an? |the )?(?:grand |combined |overall )?(?:total|aggregate|sum)(?: (?:amount|cost|price|fee|consideration|sum|payment|value))? of|totall?ing|(?:which )?(?:totals|(?:adds? up|sums? up|comes?|amount(?:s|ing)?|adding up) to(?: a total of)?)';
const IS = ` ?(?:,|\\(|;|:|\u2014|\u2013|-)? ?(?:or|so|thus|hence|i\\.e\\.,?|that is,?|namely,?|=|being|equall?ing|equals|equal to|(?:which )?(?:is|are|was|were|will be|would be|makes|gives|equals|yields|means)|${TOTAL}) (?:equal to )?${ROUGHLY}`;
const SAME = `(?: ?\\( ?| ?(?:,|\\(|\u2014|\u2013)? ?(?:or|i\\.e\\.,?|that is,?|being|equal to|(?:which )?(?:is|was|represents|equals|constitutes)|representing|constituting|equivalent to|reflecting) (?:equal to )?)${ROUGHLY}`;
// words without a figure, a bracket or a comma
const SOME = '(?:[^<>.;:(),\u2014]{0,70} )??';
const MANY = '(?:installments|instalments|payments|tranches)';
const EACH_OF = '(?:,? (?:of|at|each of|each in the amount of|in the amount of|equal to))';

// form, formula, the figures that are exact, premise, title
const FORMS = {
  share: [
    `${fig('%#', 'b')} of ${SOME}\\(?${fig('$', 'c')}\\)?(?:${IS}| ?\\( ?)${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The amount is that share of the figure before it.',
    (b, c) => `${b} of ${c} is`
  ],
  'share-first': [
    `${fig('$', 'a')}${SAME}${fig('%', 'b')} of ${SOME}\\(?${fig('$', 'c')}`,
    'b*c',
    [],
    'The amount is that share of the figure after it.',
    (b, c) => `${b} of ${c} is`
  ],
  half: [
    `\\b(?:one )?half (?:of )?${SOME}\\(?${fig('$', 'c')}\\)?${IS}${fig('$', 'a')}`,
    'c/2',
    [],
    'The amount is half of the figure before it.',
    (b, c) => `Half of ${c} is`
  ],
  payments: [
    `${fig('#', 'b')} (?:\\(<#\\d+>\\) )?(?:[\\w-]+,? ){0,4}?${MANY}${EACH_OF} ${fig('$', 'c')}(?: each| apiece)?(?:${IS}|,? (?=<[$]\\d+>,? (?:in (?:total|all|aggregate)|altogether|total)\\b))${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The payments add up to the whole amount.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  'payments-first': [
    `${fig('$', 'a')},? (?:[\\w-]+ ){0,6}?(?:payable|paid|repayable|due|divided|split) (?:in|into|by|over|as) (?:[\\w-]+ ){0,2}?\\(?${fig('#', 'b')}\\)? (?:[\\w-]+,? ){0,4}?${MANY}${EACH_OF} ${fig('$', 'c')}`,
    'b*c',
    ['b'],
    'The payments add up to the whole amount.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  rate: [
    `${fig('$', 'c')} ?(?:per|an|a|each|every|/) ?(?<per>month|week|day|hour|year|annum),? (?:for|over|during) (?:an? |the )?(?:(?:total|period|term|initial|full) (?:of )?){0,2}(?:<#\\d+> \\(|\\()?${fig('#', 'b')}\\)?[ -](?:[\\w-]+ )?(?<time>month|week|day|hour|year)s?${IS}${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The total is the rate times the time.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  'rate-year': [
    `${fig('$', 'c')} ?(?:per|a|each|every|/) ?month,? (?:for|over|during) (?:a|one|the)(?: full| whole| entire)? year${IS}${fig('$', 'a')}`,
    '12*c',
    [],
    'The total is the rate times twelve months.',
    (b, c) => `12 \u00d7 ${c} is`
  ],
  price: [
    `${fig('#', 'b')} (?<thing>[^<>.;:(),]{0,60}?) ?(?:at|@|for|priced at) (?:a (?:rate|price) of )?${fig('$', 'c')} ?(?:each|apiece|(?:per |an |a |/ ?)(?<unit>[\\w-]+))(?: [\\w-]+)?(?:${IS}|,? costs? )${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The total is the price times the number.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  // "2 + 2 is 5". With "=" it is the business of src/equation.js.
  sign: [
    `${fig('$#', 'b')} ?(?<sign>\\+|plus|minus|\u2212|-|x|\u00d7|\\*|times|\u00f7|divided by) ?${fig('$#', 'c')} (?:is|are|makes?|gives?) ${fig('$#', 'a')}`,
    null,
    ['b', 'c'],
    'The sentence states a sum.'
  ],
  rise: [
    `(?<up>increas|ris|rose|gr[eo]w|gain|climb|jump|surg|decreas|declin|drop|fell|fall|reduc|shr[aiu]nk|lost)\\w* (?:[\\w-]+ ){0,3}?(?:by )?${ROUGHLY}${fig('%', 'a')},? (?:(?:[\\w-]+ ){0,4}?)from ${ROUGHLY}${fig('$#', 'b')}(?: [^<>.;:(),]{0,40}?)? to ${ROUGHLY}${fig('$#', 'c')}`,
    null,
    [],
    'The change is counted from the first figure.'
  ],
  'rise-last': [
    `from ${ROUGHLY}${fig('$#', 'b')}(?: [^<>.;:(),]{0,40}?)? to ${ROUGHLY}${fig('$#', 'c')}(?: [^<>.;:(),]{0,40}?)? ?(?:,|\\(|\u2014|\u2013|\\b(?:is|was|represents|reflects|constitutes|means|makes|gives|or)\\b) ?(?:(?:or|which is|i\\.e\\.|representing|reflecting|a|an|its) ){0,2}(?:(?:total|overall|net|corresponding) )?(?<up>increase|rise|growth|gain|jump|decrease|decline|drop|reduction|fall|loss|cut) of ${ROUGHLY}${fig('%$#', 'a')}`,
    null,
    [],
    'The change is counted from the first figure.'
  ],
  tax: [
    `${fig('$', 'c')},? (?:[\\w-]+ ){0,3}?(?:plus|\\+|and|with) (?:an? )?${fig('%', 'b')} (?:of )?(?:[\\w-]+ ){0,2}?(?:VAT|GST|HST|tax(?:es)?|charge|surcharge|interest|gratuity|tip|commission|markup|mark-up|premium|contingency)(?:${IS}| ?\\( ?)${fig('$', 'a')}`,
    'c*(1+b)',
    [],
    'The percentage is counted on the first figure.',
    (b, c) => `${c} plus ${b} is`
  ],
  discount: [
    `${fig('$', 'c')},? (?:[\\w-]+ ){0,3}?(?:less|minus|after|reduced by|discounted by|with an?) (?:an? |the )?${fig('%', 'b')}(?: (?:[\\w-]+ ){0,2}?(?:discount|rebate|reduction|deduction|withholding|haircut|holdback|retainage))?${IS}${fig('$', 'a')}`,
    'c*(1-b)',
    [],
    'The percentage is counted on the first figure.',
    (b, c) => `${c} less ${b} is`
  ]
};
const PATTERN = Object.fromEntries(Object.entries(FORMS).map(([k, [form]]) => [k, new RegExp(form, 'gi')]));

const DOWN = /^(?:decreas|declin|decline|drop|fell|fall|reduc|shr|lost|loss|cut)/i;
// A choice, a limit or a change: the figures of such a sentence need not depend on each other.
const LOOSE =
  /\b(?:greater|lesser|higher|lower|larger|smaller|whichever|excess|exceed\w*|above|below|beyond|difference|between|remaining|balance|minimum|maximum|up to|at least|at most|not less|no less|not more|no more|more than|less than|over|under|compound\w*|cagr|average|annualized|annual(?= (?:decline|decrease|increase|growth|rise))|respectively|incremental|net of|after deduct\w*|ranging|ranges?|rounded|converted)\b/i;
// "8 of Form 1040" and "Tier 3 of $1,944,000"
const LABEL =
  /\b(?:tier|phase|section|no\.?|level|year|class|series|line|item|type|step|exhibit|part|article|clause|schedule|option|scenario|version|stage|lot|group|grade|zone|category|round|form|chapter|table|column|row|page|paragraph|note|milestone|site|building|unit|day|month|week|quarter) ?#?$/i;
const TIMELY =
  /\b(?:daily|weekly|monthly|quarterly|semi-?annual|annual|yearly)|\bper (?:day|week|month|quarter|year|annum)\b|\/ ?(?:mo|yr)\b/i;
const YEARLY =
  /\b(?:annually|yearly|per (?:year|annum)|(?:a|each|every) year|year[- ]over[- ]year|compound\w*|cagr|annualized)\b/i;
const EQUALS =
  /=|\b(?:is|are|was|were|equal\w*|makes|gives|yields|total\w*|amount\w*|adds?|sums?|comes?|constitut\w*|represent\w*)\b/i;
/** Every bracket that is closed was opened before. */
const balanced = (s) => {
  let depth = 0;
  for (const c of s) if ((depth += c === '(' ? 1 : c === ')' ? -1 : 0) < 0) return false;
  return true;
};
/** "Twenty-four" payments are 24 in a sum; "one third" stays as it is. */
const inDigits = (q) => (Number.isInteger(q.value) && !/\d/.test(q.raw) ? String(q.value) : q.raw.trim());
const WORKED = /\d\s?(?:[+*\u00d7\u00f7\u2212x-]|plus|minus|times|divided\s+by)\s?\d/i;
const YEAR = { annum: 'year' };
const SIGNS = {
  '+': 'b+c',
  plus: 'b+c',
  minus: 'b-c',
  '-': 'b-c',
  '\u2212': 'b-c',
  '\u00f7': 'b/c',
  'divided by': 'b/c'
};
const RATE = {
  'month month': 'b*c',
  'week week': 'b*c',
  'day day': 'b*c',
  'hour hour': 'b*c',
  'year year': 'b*c',
  'month year': '12*b*c'
};

/**
 * Every figure that a sentence states and explains by its other figures: { stated, formula, parts, ok ... }. "ok" says
 * whether the figures fit, and "loose" that the sentence gives a reason why they need not.
 */
export function relations(text) {
  const { words, figures } = skeleton(text);
  if (figures.length < 2) return [];
  const out = [];
  for (const [name, [, plain, whole, premise, title]] of Object.entries(FORMS))
    for (const m of words.matchAll(PATTERN[name])) {
      const { a, b, c, per, time, up, thing, unit, sign } = m.groups;
      const [x, y, z] = [a, b, c].map((i) => figures[i]);
      const before = words.slice(0, m.index);
      const after = words.slice(m.index + m[0].length);
      const share = /^(?:share|half|tax|discount)/.test(name);
      let formula = plain;
      if (up) {
        if (y.kind !== z.kind) continue;
        const down = DOWN.test(up);
        if (x.kind !== 'percent' && x.kind !== y.kind) continue;
        // "raised prices by 8% and cut the time from 52 to 38 days", "from 30 calendar days to 10 business days"
        if (name === 'rise' && /> [^<]*\b(?:and|while|but|with)\b[^<]*\bfrom\b/i.test(m[0])) continue;
        const close = m[0] + after.slice(0, 40);
        if (/\b(?:business|working|trading|court) days?\b/i.test(close) && /\bcalendar days?\b/i.test(close)) continue;
        formula = x.kind === 'percent' ? (down ? '1-c/b' : 'c/b-1') : down ? 'b-c' : 'c-b';
      }
      if (sign) formula = SIGNS[sign.toLowerCase()] ?? 'b*c';
      if (per) formula = RATE[`${YEAR[per.toLowerCase()] ?? per.toLowerCase()} ${time.toLowerCase()}`];
      // "760,368 MWh at USD 0.0485/kWh" needs a factor, and so may other pairs of units
      if (unit && !new RegExp(`\\b${unit.replace(/s$/i, '')}`, 'i').test(thing)) continue;
      if (!formula) continue;
      const parts = { ...(b && /b/.test(formula) && { b: y }), c: z };
      // a range, a working in brackets that is read elsewhere, or a figure that more words belong to
      if (
        /^ ?(?:to|[-\u2013]) ?</.test(after) ||
        /^ ?(?:\/|\u00f7|x|\u00d7|\*|\+|divided|times|multiplied|plus|less|minus)/i.test(after)
      )
        continue;
      if (/<[^>]+> ?(?:to|or|[-\u2013]) ?$/.test(before)) continue;
      // "5,000,000 of 7,500,000 shares", "$125,000 + 9 months at $6,500", "$231,780, or $254,280 if the loan is repaid"
      if (/<[^>]+> (?:out )?of (?:the |its |these )?$/.test(before) || (!sign && /\+[^()=]*$/.test(before))) continue;
      if (/^ ?(?:if|where|when|assuming|depending|unless|absent|without|net)\b/i.test(after)) continue;
      if (!balanced(m[0])) continue;
      if (y?.kind === 'number') {
        if (LABEL.test(words.slice(0, words.search(new RegExp(`<#${b}>`))))) continue;
        if (name === 'share' && y.value >= 1) continue;
      }
      if (thing && /\/|\bper\b|\bavg\b|\baverage\b/i.test(thing)) continue;
      // a price for one piece, and "Half is $702,000"
      if (share && new RegExp(`<\\$${c}>\\)? ?(?:per|each|a|an|/|unit|apiece)\\b`, 'i').test(m[0] + after)) continue;
      if (/^(?:one )?half (?:is|was|equals|would)\b/i.test(m[0])) continue;
      // "4% of the rent to A ($144,807) and 2.5% of the rent to B ($90,504), totaling $235,312"
      if (/\(<\$\d+>\)[^<]*\b(?:total|aggregate|sum)/i.test(m[0])) continue;
      const lead = m[0].slice(0, m[0].lastIndexOf('<')).trimEnd();
      // "10% of $2,000,000 ($250,000)". In "a price of $385,000,000 ($344,500,000 in cash)" the bracket holds a part,
      // and in "35% of the loan ($65,000,000), or $22,750,000" the amount itself.
      if (
        lead.endsWith('(') &&
        (!/^ ?\)/.test(after) || x.value === z.value || /^ ?\),? (?:or|i\.e\.|equal)[^<]{0,12}<\$/.test(after))
      )
        continue;
      // "half of the property ($231,780, or $254,280 if the loan is repaid)"
      if (/\( ?<[^>]+>(?! ?\))[^()]*</.test(m[0])) continue;
      // "100% of the shares for $385,000,000"
      if (y?.kind === 'percent' && y.value === 1) continue;
      // two prices and one total
      if (name === 'price' && /<\$/.test(before) && new RegExp(TOTAL, 'i').test(m[0])) continue;
      if (!oneCurrency([x, ...Object.values(parts)])) continue;
      if (sign && !/[*/]/.test(formula) && new Set([x, y, z].map((q) => q.kind)).size > 1) continue;
      // 24 payments are exactly 24
      const exact = (q) => ({ lo: q.value, hi: q.value });
      const known = Object
        .entries(parts)
        .map(([n, q]) => [n, whole.includes(n) && Number.isInteger(q.value) && !q.rough ? exact(q) : q]);
      const r = evaluate(formula, Object.fromEntries(known));
      const value = evaluate(formula, Object.fromEntries(Object.entries(parts).map(([n, q]) => [n, exact(q)]))).lo;
      const within = (r, q) => r.hi >= q.lo - 1e-9 * Math.abs(q.lo) && q.hi >= r.lo - 1e-9 * Math.abs(r.lo);
      // a percentage is a rounded figure
      const fits = (q) => within(r, q) || (y?.kind === 'percent' ? near : rounded)(value, q.value);
      // another figure of the sentence belongs in the working: "from $47 to $62 and then $71", "150 of Tier 2 at $310"
      const others = figures.filter((q) => ![x, y, z].includes(q));
      const swapped =
        (
          up &&
          others.some(
            (q) => q.kind === y.kind && [{ b: y, c: q }, { b: q, c: z }].some((v) => within(evaluate(formula, v), x))
          )
        ) ||
        (formula === 'b*c' && others.some((q) => q.kind === y.kind && near(q.value * z.value, x.value))) ||
        // "a monthly $13,541.67, or 50% of the annual salary of $325,000"
        (
          share &&
          TIMELY.test(words) &&
          [12, 4, 52, 2, 26, 24, 365, 360].some((k) => near(value, k * x.value) || near(k * value, x.value))
        );
      // "$3,200,000 plus 6% interest ($192,000)" states the interest alone
      const alone = /[-+]b/.test(formula) && within(evaluate('b*c', parts), x);
      out.push({
        name,
        stated: x,
        formula,
        parts,
        whole,
        premise,
        // the share may belong to another figure of the sentence
        ok:
          fits(x) ||
          alone ||
          swapped ||
          figures.some((q) => q !== x && q !== z && q !== y && q.kind === x.kind && fits(q)),
        loose:
          LOOSE.test(words.slice(Math.max(0, m.index - 60), m.index + m[0].length + 40)) ||
          (up && YEARLY.test(m[0] + after.slice(0, 40))) ||
          (share && !EQUALS.test(m[0].slice(m[0].indexOf('>'))) && apart(value, x.value, 2)),
        value,
        title: title?.(y && inDigits(y), z.raw.trim()),
        words: m[0]
      });
    }
  return out;
}

/** Amounts, payments, prices and changes that a sentence explains by its other figures. */
export function* relatedFigures(file, files, tally) {
  for (const b of file.blocks) {
    if (b.cells || !/\d/.test(b.text)) continue;
    const all = figuresOf(b).filter((q) => q.kind !== 'date');
    for (const [from, to] of sentences(b.text)) {
      const s = b.text.slice(from, to);
      const n = all.filter((q) => q.start >= from && q.end <= to).length;
      // small numbers without a unit are not among them: "2 + 2 is 5", "from 5 to 7, an increase of 50%"
      if (n < 2 && !(n && /\bfrom\s/i.test(s)) && !WORKED.test(s)) continue;
      for (const r of relations(s)) {
        if (r.ok) {
          tally.sums++;
          continue;
        }
        if (r.loose) continue;
        const at = (q) => ({ ...q, start: q.start + from, end: q.end + from });
        const parts = Object.fromEntries(Object.entries(r.parts).map(([n, q]) => [n, at(q)]));
        const d = sum(file, b, at(r.stated), r.formula, parts, r.whole, r.premise);
        yield { ...d, title: titleOf(r) ?? d.title };
      }
    }
  }
}
function titleOf(r) {
  const is = `${show(r.value, r.stated.kind)}, not ${r.stated.raw.trim()}`;
  if (r.name === 'sign') return null;
  if (r.title) return `${r.title[0].toUpperCase()}${r.title.slice(1)} ${is}`;
  const { b, c } = r.parts;
  const word = c.value < b.value ? 'fall' : 'rise';
  return `From ${b.raw.trim()} to ${c.raw.trim()} is a ${word} of ${show(Math.abs(r.value), r.stated.kind)}, not ${r.stated.raw.trim()}`;
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
/** "10% of the Purchase Price ($250,000)", when the paper says elsewhere what the Purchase Price is. */
export function* sharesOfNamed(file, files, tally) {
  const named = amounts(file);
  if (!named.size) return;
  let all;
  const names = [...named.keys()].sort((a, b) => b.length - a.length).map(escaped).join('|');
  // "the Purchase Price Adjustment" is another thing
  const use = new RegExp(
    `(?<=\\b(?:of|half)\\s+(?:(?:the|such|said|its|our)\\s+)?)(?:${names})(?![\\p{L}\\d'\u2019-]|\\s+\\p{Lu})`,
    'gu'
  );
  for (const b of file.blocks) {
    if (b.cells || !/%|percent|per cent|half|third|quarter/i.test(b.text)) continue;
    for (const [from, to] of sentences(b.text)) {
      const s = b.text.slice(from, to);
      for (const m of s.matchAll(use)) {
        const x = named.get(m[0].replace(/\s+/g, ' '));
        const raw = x.q.raw.trim();
        // "10% of the Cash Consideration of $38.65M" says itself how much that is
        if (/^\s+of\s+[$\u20ac\u00a3\u20b9]/.test(s.slice(m.index + m[0].length))) continue;
        for (const r of relations(s.slice(0, m.index) + raw + s.slice(m.index + m[0].length))) {
          if (r.stated.start < m.index && /^\s*\(\s*[$\u20ac\u00a3\u20b9]/.test(s.slice(m.index + m[0].length)))
            continue;
          if (r.parts.c.start !== m.index || (x.block === b && x.q.start >= from && x.q.end <= to)) continue;
          if (r.ok) {
            tally.sums++;
            continue;
          }
          if (r.loose || apart(r.value, r.stated.value, 2)) continue;
          // a share of another amount of the paper: perhaps the name stands for that one here
          const amount = r.parts.b ? r.stated.value / r.parts.b.value : 2 * r.stated.value;
          all ??= file.blocks.flatMap((y) =>
            quantities(y.text, { table: !!y.cells }).filter((q) => q.kind === 'money').map((q) => q.value));
          const back = (q) =>
            q.start > m.index
              ? { ...q, start: q.start + from + m[0].length - raw.length }
              : { ...q, start: q.start + from };
          const here = Object
            .entries({ a: r.stated, ...r.parts })
            .filter(([n]) => n !== 'c')
            .map(([n, q]) => [n, back(q)]);
          const first = Math.min(from + m.index, ...here.map(([, q]) => q.start));
          const last = Math.max(from + m.index + m[0].length, ...here.map(([, q]) => q.start + q.raw.length));
          const passage = excerpt(file, b, first, last, 90);
          const figures = Object.fromEntries(here.map(([n, q]) => [n, { exhibit: 0, raw: q.raw.trim() }]));
          yield {
            rule: 'formula',
            weight: 80,
            loose: all.some((v) => near(v, amount)),
            title: `${r.parts.b ? `${r.parts.b.raw.trim()} of` : 'Half of'} the ${x.name} (${raw}) is ${show(r.value, 'money')}, not ${r.stated.raw.trim()}`,
            exhibits: [passage, excerpt(file, x.block, x.q.start, x.q.end, 90)],
            proof: { stated: 'a', formula: r.formula, figures: { ...figures, c: { exhibit: 1, raw } }, whole: r.whole },
            premise: `The ${x.name} is the one in the second passage.`,
            ask: `Which is wrong, the share or the ${x.name}?`
          };
        }
      }
    }
  }
}
