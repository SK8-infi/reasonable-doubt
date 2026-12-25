// How the figures of one sentence depend on each other, when the sentence says it in words: a share of an amount, a
// number of equal payments, a rate and a time, a rise from one figure to another, a price with its tax.
//
// Each form is written for a sentence whose figures are taken out: "<%0> of the price of <$1>, which is <$2>".
import { evaluate } from '../kernel.js';
import { WORDS } from '../words.js';
import { skeleton, near, rounded, apart, oneCurrency, inDigits } from './passage.js';

const fig = (kinds, name) => `<[${kinds}](?<${name}>\\d+)>`;
const ROUGHLY = '(?:approximately |about |roughly |exactly |only |just |an? |the )?';
const TOTAL =
  '(?:(?:for|in|making|giving|with|at) )?(?:an? |the )?(?:grand |combined |overall )?(?:total|aggregate|sum)(?: (?:amount|cost|price|fee|consideration|sum|payment|value))? of|totall?ing|(?:which )?(?:totals|(?:adds? up|sums? up|comes?|amount(?:s|ing)?|adding up) to(?: a total of)?)';
const IS = ` ?(?:,|\\(|;|:|\u2014|\u2013|-)? ?(?:or|so|thus|hence|i\\.e\\.,?|that is,?|namely,?|=|being|equall?ing|equals|equal to|(?:which )?(?:is|are|was|were|will be|would be|makes|gives|equals|yields|means)|${TOTAL}) (?:equal to )?${ROUGHLY}`;
const SAME = `(?: ?\\( ?| ?(?:,|\\(|\u2014|\u2013)? ?(?:or|i\\.e\\.,?|that is,?|being|equal to|(?:which )?(?:is|was|represents|equals|constitutes)|representing|constituting|equivalent to|reflecting) (?:equal to )?)${ROUGHLY}`;
// words without a figure, a bracket or a comma
const SOME = '(?:[^<>.;:(),\u2014]{0,70} )??';
const MANY = '(?:installments|instalments|payments|tranches)';
const TAX =
  '(?:(?:sales |service |value[- ]added |state |city |local )?tax|VAT|[CSI]?GST|HST|PST|QST|cess|TDS|tip|gratuity|service charge|surcharge)';
// a percentage that somebody sets: 18% is 18%, and no figure between 17.5% and 18.5%
const SET = `(?:${TAX}|discount|rebate|commission|levy|duty|deposit|down payment|withholding|retention|premium|bonus)`;
const COUNTED =
  '(?:hours?|hrs?|days?|nights?|weeks?|months?|units?|pieces?|pcs|items?|shares?|tickets?|seats?|copies|pages?|licen[cs]es?|users?|persons?|people|guests?|sessions?|visits?|chairs?|boxes|kg|litres?|liters?)';
const EACH_OF = '(?:,? (?:of|at|each of|each in the amount of|in the amount of|equal to))';

// "from $1,000 to $1,100, which is a"
const FROM_TO = `from ${ROUGHLY}${fig('$#', 'b')}(?: [^<>.;:(),]{0,40}?)? to ${ROUGHLY}${fig('$#', 'c')}(?: [^<>.;:(),]{0,40}?)? ?(?:,|\\(|\u2014|\u2013|\\b(?:is|was|represents|reflects|constitutes|means|makes|gives|or)\\b) ?(?:(?:or|which is|i\\.e\\.|representing|reflecting|a|an|its) ){0,2}(?:(?:total|overall|net|corresponding) )?`;

// form, formula, the figures that are exact, premise, title
const FORMS = {
  share: [
    `${fig('%#', 'b')} (?:of|(?<=<%\\d+> )on) ${SOME}\\(?${fig('$', 'c')}\\)?(?:${IS}| ?\\( ?)${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The amount is that share of the figure before it.',
    (b, c) => `${b} of ${c} is`
  ],
  'share-first': [
    `${fig('$', 'a')}(?: per [\\w-]+)?${SAME}${fig('%', 'b')} of ${SOME}\\(?${fig('$', 'c')}`,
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
    `${fig('#', 'b')} (?<thing>[^<>.;:(),]{0,60}?) ?(?:at|@|for|priced at) (?:a (?:rate|price) of )?${fig('$', 'c')} ?(?:each|apiece|(?:per |an |a |/ ?)(?<unit>[\\w-]+))(?: [\\w-]+)?(?:${IS}|,? costs? | ?\\( ?(?=<[$]\\d+>\\)))${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The total is the price times the number.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  // "12 hours at $250 = $3,000": what is counted by the piece or by the hour needs no "each"
  'price-at': [
    `${fig('#', 'b')} (?:[\\w-]+ ){0,2}?${COUNTED}(?: of [\\w-]+)? ?(?:at|@) ?${fig('$', 'c')}${IS}${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The total is the price times the number.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  // "Drafting, 12 hours @ $250/hour: $3,000", a line of a bill that ends with its amount
  line: [
    `(?:^|[ (])${fig('#x', 'b')} ?(?:(?:(?:[\\w-]+ ){0,2}?${COUNTED} ?)?(?:at|@|x|\u00d7|\\*))? ?${fig('$', 'c')}(?: ?(?:each|apiece|ea\\.?|(?:per |an |a |/ ?)[\\w-]+))? ?\\)? ?(?:[-\u2013\u2014:=,;]|\\.{2,})? ?${fig('$', 'a')}$`,
    'b*c',
    ['b'],
    'The amount is the price times the number.',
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
    `${FROM_TO}(?<up>increase|rise|growth|gain|jump|decrease|decline|drop|reduction|fall|loss|cut) of ${ROUGHLY}${fig('%$#', 'a')}`,
    null,
    [],
    'The change is counted from the first figure.'
  ],
  'raise-last': [
    `${FROM_TO}${fig('%', 'a')} (?<up>increase|raise|rise|growth|gain|jump|decrease|decline|drop|reduction|cut)\\b`,
    null,
    [],
    'The change is counted from the first figure.'
  ],
  tax: [
    `${fig('$', 'c')},? (?:[\\w-]+ ){0,3}?(?:plus|\\+|and|with) (?:an? )?${fig('%', 'b')} (?:of )?(?:[\\w-]+ ){0,2}?(?:VAT|GST|HST|tax(?:es)?|charge|surcharge|interest|gratuity|tip|commission|markup|mark-up|premium|contingency)(?:${IS}| ?\\( ?)${fig('$', 'a')}`,
    'c*(1+b)',
    [],
    'The percentage is counted on the first figure.',
    (b, c, formula) => (formula === 'b*c' ? `${b} of ${c} is` : `${c} plus ${b} is`)
  ],
  // "$50,000 plus 18% GST of $9,000", "$50,000 plus GST at 18%, $9,000"
  'tax-of': [
    `${fig('$', 'c')},? (?:[\\w-]+ ){0,3}?(?:plus|\\+|and) (?:an? )?${fig('%', 'b')} ${TAX} (?:of|at|amounting to|being) ${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The percentage is counted on the first figure and is not rounded.',
    (b, c) => `${b} of ${c} is`
  ],
  'tax-at': [
    `${fig('$', 'c')},? (?:[\\w-]+ ){0,3}?(?:plus|\\+|and) (?:an? |the )?${TAX} (?:(?:at|of|@) (?:a rate of )?|\\( ?)${fig('%', 'b')}\\)? ?(?:of|amounting to|being|=|:|,|\\() ?${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The percentage is counted on the first figure and is not rounded.',
    (b, c) => `${b} of ${c} is`
  ],
  'tax-in': [
    `${fig('$', 'a')},? \\(?(?:including|incl\\.?|inclusive of|with) (?:an? |the )?${fig('%', 'b')} ${TAX} on ${fig('$', 'c')}`,
    'c*(1+b)',
    ['b'],
    'The percentage is counted on the last figure and is not rounded.',
    (b, c) => `${c} plus ${b} is`
  ],
  'share-on': [
    `${fig('%', 'b')} (?:[\\w-]+ )?${SET} on ${SOME}${fig('$', 'c')}(?:${IS}| ?\\( ?)${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The percentage is counted on the first amount and is not rounded.',
    (b, c) => `${b} of ${c} is`
  ],
  // "revenue of $126.4M and a royalty rate of 6.5%, yielding a claimed royalty of $8,216,000"
  yield: [
    `${fig('$', 'c')}(?: ?\\([^()]*\\))?,? (?:[^<>.;()]{0,50} )?(?:and|at|by|times|using|applying|with) (?:[^<>.;()]{0,50} )?(?:rate|percentage|royalty|commission|fee|factor)s? of ${fig('%', 'b')},? (?:thereby |thus )?(?:yield(?:ing|s)|result(?:ing|s) in|produc(?:ing|es)|generat(?:ing|es)|giving|arriving at|which (?:yields|equals|gives)) (?:an? |the )?(?:[\\w-]+ ){0,5}?(?:of )?${ROUGHLY}${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The result is the rate of the amount before it.',
    (b, c) => `${b} of ${c} is`
  ],
  // "The 17% differential applied to $47,612,000 yields savings of $8,094,040"
  'applied-to': [
    `${fig('%', 'b')} (?:(?:\\([^()]{0,60}\\)|[^<>.;()]){0,160}? )?(?:applied|multiplied) (?:to|by|against) ${SOME}\\(?${fig('$', 'c')}\\)?,? (?:would |will |thereby |thus )?(?:yield(?:s|ing)?|result(?:s|ing)? in|produc(?:es|ing)|generat(?:es|ing)|giv(?:es|ing)|equals?|is|(?:which )?totals) (?:an? |the )?(?:[\\w'-]+ ){0,6}?(?:of )?${ROUGHLY}${fig('$', 'a')}`,
    'b*c',
    ['b'],
    'The result is the percentage of the amount it is applied to.',
    (b, c) => `${b} of ${c} is`
  ],
  // "a payment of $747,600, calculated as 620 acres of prime farmland at $1,200 per acre"
  'worked-out': [
    `${fig('$', 'a')}\\)?,? \\(?(?:which is |being )?(?:calculated|computed|determined|figured) (?:as|by multiplying) ${ROUGHLY}${fig('#', 'b')} (?<thing>[^<>.;:(),]{0,60}?) ?(?:at|@|times|multiplied by|by) (?:a (?:rate|price) of )?${fig('$', 'c')} ?(?:each|apiece|(?:per |an |a |/ ?)(?<unit>[\\w-]+))`,
    'b*c',
    ['b'],
    'The amount is the price times the number.',
    (b, c) => `${b} \u00d7 ${c} is`
  ],
  // "$57,600, representing twelve weeks of base pay calculated from her annual salary of $249,600"
  'of-a-year': [
    `${fig('$', 'a')}\\)?,? \\(?(?:or|being|representing|equal to|equivalent to|equalling|which (?:is|represents|equals)|i\\.e\\.,?|the equivalent of) ${ROUGHLY}(?:<#\\d+> \\(|\\()?${fig('#', 'b')}\\)? (?<time>week|month)s?['\u2019]?(?: of)?(?: [\\w'\u2019-]+){0,12}? (?:annual|yearly) (?:[\\w-]+ ){0,2}?(?:salary|compensation|pay|wages?|fee|rent) (?:of|at|\\() ?${fig('$', 'c')}`,
    null,
    ['b'],
    'A year has 52 weeks or 12 months.',
    (b, c, formula) => `${b} ${/52/.test(formula) ? 'weeks' : 'months'} of ${c} a year are`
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
/** The formula that the words of a sentence stand for, or nothing when they stand for none. */
function formulaOf(name, { per, time, up, sign }, x, y, z, said) {
  // "$50,000 plus 18% GST ($9,000)": a price is not less with its tax, so this is the tax
  if (name === 'tax' && x.value < z.value && new RegExp(`${TAX}[^<]*<[$]`, 'i').test(said)) return 'b*c';
  if (sign) return SIGNS[sign.toLowerCase()] ?? 'b*c';
  if (name === 'of-a-year') return time.toLowerCase() === 'week' ? 'c*b/52' : 'c*b/12';
  if (per) return RATE[`${YEAR[per.toLowerCase()] ?? per.toLowerCase()} ${time.toLowerCase()}`];
  if (!up) return FORMS[name][1];
  if (y.kind !== z.kind || (x.kind !== 'percent' && x.kind !== y.kind)) return null;
  const down = DOWN.test(up);
  return x.kind === 'percent' ? (down ? '1-c/b' : 'c/b-1') : down ? 'b-c' : 'c-b';
}

// "8 of Form 1040" and "Tier 3 of $1,944,000"
const LABEL =
  /\b(?:tier|phase|section|no\.?|level|year|class|series|line|item|type|step|exhibit|part|article|clause|schedule|option|scenario|version|stage|lot|group|grade|zone|category|round|form|chapter|table|column|row|page|paragraph|note|milestone|site|building|unit|room|suite|floor|apartment|apt|seat|gate|day|month|week|quarter) ?#?$/i;
/** True when every bracket that is closed was opened before. */
const balanced = (s) => {
  let depth = 0;
  for (const c of s) if ((depth += c === '(' ? 1 : c === ')' ? -1 : 0) < 0) return false;
  return true;
};
/**
 * Why the figures of a sentence need not depend on each other, although its words look like it. Every reason was taught
 * by a sentence of a real paper; most are quoted. `said` is what was read, `before` and `after` stand around it.
 */
const UNRELATED = {
  // "10% of his pro rata share of the Base Purchase Price"
  'a share of a share': ({ share, said }) =>
    share && /> of [^<]*\b(?:shares?|portion|part|percentage|half|third|quarter|allocation) of\b/i.test(said),
  // "$540,000 per year, representing 6.43% of the contract value and $4.50 per unit"
  'another amount follows': ({ name, said }) => name === 'share-first' && /^<\$\d+> per .*> of [^<]*\band\b/i.test(said),
  // "90% of the Equity Value ($106,740,000), less the Rollover Amount"
  'something is taken off or added': ({ after }) =>
    /^ ?\)?,? ?(?:less|minus|plus|net of|reduced by|increased by|together with)\b/i.test(after),
  // "raised prices by 8% and cut the time from 52 to 38 days"
  'two changes': ({ name, said }) => name === 'rise' && /> [^<]*\b(?:and|while|but|with)\b[^<]*\bfrom\b/i.test(said),
  // "from 30 calendar days to 10 business days"
  'two kinds of days': ({ up, said, after }) =>
    up &&
    /\b(?:business|working|trading|court) days?\b/i.test(said + after.slice(0, 40)) &&
    /\bcalendar days?\b/i.test(said + after.slice(0, 40)),
  // "from 4 years to 18 months"
  'two units of time': ({ up, said }) => {
    const units = [...said.matchAll(/> ?-?(day|week|month|quarter|year)s?\b/gi)].map((m) => m[1].toLowerCase());
    return up && new Set(units).size > 1;
  },
  // "760,368 MWh at USD 0.0485/kWh"
  'the price of another unit': ({ unit, thing }) =>
    unit &&
    !new RegExp(`\\b${unit.replace(/s$/i, '')}`, 'i').test(thing),
  'a range, or a working that goes on': ({ before, after }) =>
    /^ ?(?:to|[-\u2013]) ?</.test(after) ||
    /^ ?(?:\/|\u00f7|x|\u00d7|\*|\+|\u2212|[-\u2013] ?<|divided|times|multiplied|plus|less|minus)/i.test(after) ||
    /<[^>]+> ?(?:to|or|[-\u2013]) ?$/.test(before),
  // "5,000,000 of 7,500,000 shares at $8.00"
  'the smaller number counts': ({ before }) => /<[^>]+> (?:out )?of (?:the |its |these )?$/.test(before),
  // "45,000 MMBtu/day \u00d7 365 days \u00d7 $0.32 = $5,256,000"
  'a longer product': ({ name, before }) =>
    /^(?:line|price-at)$/.test(name) &&
    />[^<>]{0,20}(?:[x\u00d7*/+\u00f7-]|times|by) ?$/i.test(before),
  // "3 chairs at $120 and 2 chairs at $300 = $960"
  'several prices and one amount': ({ name, before }) =>
    /^(?:line|price)/.test(name) &&
    /(?:\bat|@|x|\u00d7|\*|for) ?<\$\d+>(?: ?(?:each|apiece|ea\.?|(?:per |an |a |\/ ?)[\w-]+))?(?: [\w-]+){0,3}? ?(?:,|;|&|\band\b|\bplus\b|\+)[^<>]{0,30}$/i.test(
      before
    ),
  // "about 12 hours at $250: $3,200"
  'nobody counted': ({ name, before }) =>
    /^(?:line|price|price-at|rate)$/.test(name) &&
    /\b(?:about|approximately|approx\.?|around|roughly|some|nearly|almost|over|under|up to|at least)\W*$/i.test(before),
  // "12 x $250" reads the sign with the number, "12 $250" has none
  'nothing between the number and the price': ({ name, y, said }) =>
    name === 'line' &&
    y.kind === 'number' &&
    !/(?:\bat|@|x|\u00d7|\*) ?<\$/i.test(said),
  // "$125,000 + 9 months at $6,500 per month"
  'a longer sum': ({ sign, before }) => !sign && /\+[^()=]*$/.test(before),
  'a condition follows': ({ after }) =>
    /^ ?(?:if|where|when|assuming|depending|unless|absent|without|net)\b/i.test(after),
  'one figure inside a bracket, the other outside': ({ said }) => !balanced(said),
  // "Tier 3 of $1,944,000"
  'the number of a tier, a line or a section': ({ y, b, words }) =>
    y?.kind === 'number' &&
    LABEL.test(words.slice(0, words.search(new RegExp(`<#${b}>`)))),
  // "three of $1,000,000 is"
  'no share': ({ name, y }) => name === 'share' && y.kind === 'number' && y.value >= 1,
  'an average or a rate of its own': ({ thing }) => thing && /\/|\bper\b|\bavg\b|\baverage\b/i.test(thing),
  'a price for one piece': ({ share, c, said, after }) =>
    share &&
    new RegExp(`<\\$${c}>\\)? ?(?:per|each|a|an|/|unit|apiece)\\b`, 'i').test(said + after),
  // "Half is $702,000"
  'half of something else': ({ said }) => /^(?:one )?half (?:is|was|equals|would)\b/i.test(said),
  // "4% of the rent to A ($144,807) and 2.5% of it to B ($90,504), totaling $235,312"
  'a total of two shares': ({ said }) => /\(<\$\d+>\)[^<]*\b(?:total|aggregate|sum)/i.test(said),
  // "a price of $385,000,000 ($344,500,000 in cash)" and "35% of the loan ($65,000,000), or $22,750,000"
  'a bracket with a part, or with the amount itself': ({ said, after, x, z }) =>
    said.slice(0, said.lastIndexOf('<')).trimEnd().endsWith('(') &&
    (!/^ ?\)/.test(after) || x.value === z.value || /^ ?\),? (?:or|i\.e\.|equal)[^<]{0,12}<\$/.test(after)),
  // "half of the property ($231,780, or $254,280 if the loan is repaid)"
  'a choice': ({ name, said }) => name !== 'line' && /\( ?<[^>]+>(?! ?\))[^()]*</.test(said),
  // "100% of the shares for $385,000,000"
  'all of it': ({ y }) => y?.kind === 'percent' && y.value === 1,
  'two prices and one total': ({ name, before, said }) =>
    /^price/.test(name) &&
    /<\$/.test(before) &&
    new RegExp(TOTAL, 'i').test(said),
  'two currencies': ({ x, parts }) => !oneCurrency([x, ...Object.values(parts)]),
  'a sum of different things': ({ sign, formula, x, y, z }) =>
    sign &&
    !/[*/]/.test(formula) &&
    new Set([x, y, z].map((q) => q.kind)).size > 1
};

// "fifteen percent (15%) of" and "Fifty-Two Million Dollars ($52,000,000)" say one figure twice
const TWICE = /\b(?:[a-z]+(?:[- ][a-z]+){0,4} )?per ?cent \((<%\d+>)\)/gi;
const IN_WORDS = new RegExp(
  `(?<![\\p{L}\\d-])(?:${WORDS})(?: (?:and )?(?:no|${WORDS})(?:/100)?)? (?:US |U\\.S\\. |United States )?(?:Dollars|Euros?|Pounds(?: Sterling)?|Rupees)(?: and (?:${WORDS}) Cents)? \\((?:US)?(<\\$\\d+>)\\)`,
  'giu'
);
// A choice, a limit or a change: the figures of such a sentence need not depend on each other.
const LOOSE =
  /\b(?:greater|lesser|higher|lower|larger|smaller|whichever|excess|exceed\w*|above|below|beyond|difference|between|remaining|balance|minimum|maximum|up to|at least|at most|not less|no less|not more|no more|more than|less than|over|under|compound\w*|cagr|average|annualized|annual(?= (?:decline|decrease|increase|growth|rise))|respectively|incremental|net of|after deduct\w*|ranging|ranges?|rounded|converted)\b/i;
// "equal to 1.5% of the Enterprise Value ($5,211,000)" sets the percentage. "$425,000 represents 0.23%" describes it.
const EXACT = /^<%\d+> of (?:the |its |such |our )?[^<>]*<\$\d+> ?\( ?<\$\d+>$/;
// "shall not exceed 15% of the Price ($2,601,937.50)": a limit, but the bracket still says how much the share is
const LIMIT =
  /\b(?:(?:not |never |event )(?:to )?exceed|up to|maximum|minimum|at least|at most|not less|no less|not more|no more|more than|less than|greater|lesser|higher|lower|larger|smaller|whichever)\b/gi;
const IN_BRACKETS = /> ?\( ?<\$\d+>$/;
const TIMELY =
  /\b(?:daily|weekly|monthly|quarterly|semi-?annual|annual|yearly)|\bper (?:day|week|month|quarter|year|annum)\b|\/ ?(?:mo|yr)\b/i;
const YEARLY =
  /\b(?:annually|yearly|per (?:year|annum)|(?:a|each|every) year|year[- ]over[- ]year|compound\w*|cagr|annualized)\b/i;
const EQUALS =
  /=|\b(?:is|are|was|were|equal\w*|makes|gives|yields|total\w*|amount\w*|adds?|sums?|comes?|constitut\w*|represent\w*)\b/i;
const exact = (q) => ({ lo: q.value, hi: q.value });
const within = (r, q) => r.hi >= q.lo - 1e-9 * Math.abs(q.lo) && q.hi >= r.lo - 1e-9 * Math.abs(r.lo);

/** Whether the figures fit, for one reason or another, and whether the sentence says why they need not. */
function judge(r) {
  const { name, x, y, z, up, share, formula, parts, whole, words, said, after, at, figures, face } = r;
  const each = (f) => Object.fromEntries(Object.entries(parts).map(([n, q]) => [n, f(q, n)]));
  // 24 payments are exactly 24, and a tax of 18% is exactly 18%
  const range = evaluate(
    formula,
    each((q, n) => {
      const counts = whole.includes(n) && (Number.isInteger(q.value) || q.kind === 'percent');
      return (counts || (face && q.kind !== 'percent')) && !q.rough ? exact(q) : q;
    })
  );
  const value = evaluate(formula, each(exact)).lo;
  // "$425,000 represents 0.23% of the price" describes, and the percentage is rounded. "18% of $85,000 is $15,500"
  // computes: in none of 222 such sentences of our papers was the percentage a rounded one. The doubt names this as
  // its premise.
  const strict = whole.includes('b') && y?.kind === 'percent' && within(evaluate(formula, parts), x);
  // a percentage is a rounded figure
  const set = y?.kind === 'percent' && whole.includes('b') && !x.rough && !z.rough && EXACT.test(said);
  const fits = (q) => within(range, q) || (y?.kind === 'percent' && !set ? near : rounded)(value, q.value);
  const others = figures.filter((q) => ![x, y, z].includes(q));
  const ok =
    fits(x) ||
    // "$3,200,000 plus 6% interest ($192,000)" states the interest alone
    (
      /[-+]b/.test(formula) &&
      within(evaluate('b*c', parts), x)
    ) ||
    // "15% on $14.5M = $16,675,000" states the amount with the percentage on top of it
    (share && y?.kind === 'percent' && / on /.test(said) && rounded(z.value * (1 + y.value), x.value)) ||
    // the share may belong to another figure of the sentence
    others.some((q) => q.kind === x.kind && fits(q)) ||
    // another figure belongs in the working: "from $47 to $62 and then $71", "150 of Tier 2 at $310"
    (
      up &&
      others.some(
        (q) => q.kind === y.kind && [{ b: y, c: q }, { b: q, c: z }].some((v) => within(evaluate(formula, v), x))
      )
    ) ||
    (
      formula === 'b*c' &&
      others.some((q) => q.kind === y.kind && (name === 'applied-to' ? rounded : near)(q.value * z.value, x.value))
    ) ||
    // "a monthly $13,541.67, or 50% of the annual salary of $325,000"
    (
      share &&
      TIMELY.test(words) &&
      [12, 4, 52, 2, 26, 24, 365, 360].some((k) => near(value, k * x.value) || near(k * value, x.value))
    );
  // "the differential between 37% and 20% applied to": what stands before the word says where the percentage is from
  const from = name === 'applied-to' ? at + said.search(/(?:applied|multiplied) (?:to|by|against)/i) : Math.max(0, at - 60);
  const around = words.slice(from, at + said.length + 40);
  const loose =
    LOOSE.test(name === 'share' && IN_BRACKETS.test(said) ? around.replace(LIMIT, '') : around) ||
    (up && YEARLY.test(said + after.slice(0, 40))) ||
    // "capitalizing the income of $1,406,000 at a rate of 5.0% yields $28,120,000" divides
    (name === 'yield' && Math.abs(value / x.value - 1) > 0.35) ||
    // "12 x $250 $10,000": nothing says that the last figure is the amount of the others
    (
      ((name === 'line' && !/[:=]/.test(said)) || (share && !EQUALS.test(said.slice(said.indexOf('>'))))) &&
      apart(value, x.value, 2)
    );
  return { name, stated: x, formula, parts, whole, ok, loose, strict, value };
}

/**
 * Every figure that a sentence states and explains by its other figures: { stated, formula, parts, ok ... }. "ok" says
 * whether the figures fit, and "loose" that the sentence gives a reason why they need not. With `face`, "$2 million" is
 * two million and not any amount that rounds to it.
 */
export function relations(text, face = false) {
  const { words: all, figures } = skeleton(text);
  if (figures.length < 2) return [];
  const words = all.replace(TWICE, '$1').replace(IN_WORDS, '$1');
  const out = [];
  for (const [name, [, , whole, premise, title]] of Object.entries(FORMS))
    for (const m of words.matchAll(PATTERN[name])) {
      const { a, b, c } = m.groups;
      const [x, y, z] = [a, b, c].map((i) => figures[i]);
      const formula = formulaOf(name, m.groups, x, y, z, m[0]);
      if (!formula) continue;
      const r = {
        ...m.groups,
        name,
        x,
        y,
        z,
        formula,
        whole,
        words,
        figures,
        face,
        parts: { ...(b && /b/.test(formula) && { b: y }), c: z },
        share: /^(?:share|half|tax|discount)/.test(name),
        said: m[0],
        at: m.index,
        before: words.slice(0, m.index),
        after: words.slice(m.index + m[0].length)
      };
      if (Object.values(UNRELATED).some((reason) => reason(r))) continue;
      const found = judge(r);
      out.push({
        ...found,
        premise: found.strict && !/rounded/.test(premise) ? 'The percentage is exact and not rounded.' : premise,
        title: title?.(y && inDigits(y), z.raw.trim(), formula)
      });
    }
  return out;
}
