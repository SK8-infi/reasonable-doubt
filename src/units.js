// Figures with their units, and what the units let one work out: an amount per hour goes with a number of hours, a bill
// that six people share is an amount per person, and 45 pages at 15 pages per hour take three hours.
//
// Meant for a few plain sentences. `measured` reads its figures, each with its unit and with what the words beside
// it call it: a total, a result, or what is left. `working` looks for the one way in which others lead to a figure.
import { quantities, readQuantity, asides } from './quantity.js';
import { flat } from './currency.js';
import { WORDS } from './words.js';
import { namedDays } from './named-days.js';

const TIME = {
  minute: 'minute',
  min: 'minute',
  hour: 'hour',
  hr: 'hour',
  day: 'day',
  week: 'week',
  wk: 'week',
  month: 'month',
  mo: 'month',
  year: 'year',
  yr: 'year',
  annum: 'year'
};
const EVERY = {
  hourly: 'hour',
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
  annually: 'year',
  annual: 'year'
};
// How many of one unit make the other. A month has no fixed number of days.
const MADE_OF = { 'year month': 12, 'year week': 52, 'week day': 7, 'day hour': 24, 'hour minute': 60 };
// "$100 a day for two weeks" may mean ten working days, and "$20 an hour for three days" is not 72 hours
const UNSURE_RATE = ['week day', 'day hour'];

const SMALL =
  'of|at|per|for|in|on|by|who|whom|whose|which|that|and|or|to|each|every|is|are|was|were|be|will|would|shall|should|must|may|can|has|have|had|with|from|a|an|the|than|as|under|over|if|when|then|so|plus|less|minus|after|before|within|until|it|he|she|they|we|you|i|this|these|those|not|but|because|while|my|our|your|his|her|its|their|cost|costs|pays?|gets?|remain|times|last|next|today|yesterday|tomorrow|during|over|through|while|since|did|does|do|came|went|voted|works?|worked';
const FILLER =
  /^(?:more|fewer|left|total|altogether|remaining|additional|extra|other|new|full|whole|equal|further|combined|apiece|long|again|now|already|together|off|down|upfront)$/;
const W = "[\\p{L}][\\p{L}'\u2019]*";
const NOUNS = new RegExp(`^(?:\\s*\\([^()]{1,12}\\))?((?:[\\s-]+(?!(?:${SMALL})\\b)${W}){1,4})`, 'iu');
const LABEL = new RegExp(`(?:^|[.;,\\n]\\s*)(${W}(?:\\s+${W}){0,3}):\\s*$`, 'iu');
export const singular = (w) =>
  w.toLowerCase()
    .replace(/['\u2019]s?$/, '')
    .replace(/^people$/, 'person')
    .replace(/^children$/, 'child')
    .replace(/ies$/, 'y')
    .replace(/(?<=ss|x|ch|sh)es$|(?<=[^s])s$/, '');

const PER = new RegExp(
  `^\\s*(?:,\\s*(?=per\\b))?(?:(?:per|an?|each|every|for\\s+(?:each|every))\\s+|\\/\\s*)(${W})(?:\\s+(${W}))?`,
  'iu'
);
const APIECE =
  /^\s*(?:each(?=\s*(?:[.,;:)]|$)|\s+(?:and|or|for|in|so|plus|making|totall?ing)\b)|(?:apiece|a\s+piece|per\s+(?:piece|head))\b)/i;
// "each ticket costs", "an apple is", but not the "each" of the figure before: "3 shares at $20 each, in total $70"
const EACH = new RegExp(
  `(?<![\\d%]\\s)\\b(?:each|every|one|per|an?)\\s+(?:of\\s+(?:the|them|its|our)\\s+)?(?:(?!(?:and|or|total)\\b)${W}\\s+){1,6}?(?:about\\s+)?$`,
  'iu'
);
const EACH_OF = new RegExp(`(?<![\\d%]\\s)\\beach\\b(?:\\s+(?!(?:and|or|total)\\b)${W}){0,6}?\\s*$`, 'iu');
const LY = Object.keys(EVERY).join('|');
const RATE_BEFORE = new RegExp(`\\b(${LY})\\b(?:\\s+${W}){0,5}?\\s*(?::|=)?\\s*$`, 'iu');
const RATE_AFTER = new RegExp(`^\\s*(${LY})\\b(?!\\s+(?:payments?|installments?|instalments?))`, 'iu');
// "$2,000 is the monthly rent", "$2,000 is the rent per month"
const RATE_IS = new RegExp(
  `^\\s+(?:is|was)\\s+(?:the|our|my|his|her|their|your|its)\\s+(?:(${LY})\\s+${W}|${W}\\s+(?:per|an?|each|every)\\s+(${W}))`,
  'iu'
);

const LINK =
  "(?:\\s+(?:an?|the|about|exactly|only|just|of|to|is|are|was|were|be|will|would|shall|should|come|comes|due|for|my|our|your|his|her|its|their|now|still)|\\s*[:=\u2014\u2013-])*\\s*$";
const TOTAL = new RegExp(
  `\\b(?:total(?:s|l?ing|l?ed)?|altogether|in\\s+all|aggregate|combined|sum|overall)\\b(?:\\s+(?!(?:and|or)\\b)${W}){0,6}?${LINK}`,
  'iu'
);
const TOTAL_AFTER = new RegExp(
  `^(?:\\s+(?!(?:and|or|for|of)\\b)${W}){0,3}?\\s*,?\\s*(?:in\\s+(?:total|all|aggregate)|altogether|total|combined)\\b(?!(?:\\s+${W}){0,4}\\s*[:=$\u20ac\u00a3\u20b9\\d])`,
  'iu'
);
// "extendable to 120 days total", "an overall score of 8"
const NO_TOTAL =
  /\b(?:exten[ds]\w*|increas\w*|rais\w*|reduc\w*|expand\w*)\s+to\s*$|(?:score|rating|rank|grade|index)\s+(?:of|is|was)\s*$|\b(?:total|aggregate|combined|overall)\s+(?:limits?|cap|retention|deductible|coverage)\b[^.;]*$/i;
// "with $23,166,000 total hard costs remaining"
const LEFT_OVER = /^\s*(?:in\s+)?total\s+(?:[\w-]+\s+){0,4}?(?:remain\w*|left|unallocated|outstanding)\b/i;
// "Revenue of $110 million, EBITDA of $22 million, and Total Debt of $137 million"
const ONE_MORE =
  /^,?\s+and\s+(?:an?\s+|the\s+|its\s+)?(?:total|aggregate|combined|overall)\s+(?:[\p{L}-]+\s+){1,3}(?:of|at)\s*$/iu;
// "a closing balance" needs one to begin with
const CLOSING =
  /\b(?:closing|ending|end|final)\s+(?:\p{L}+\s+){0,2}?balance\b|\bdeposits?\b[^]{0,80}\bwithdr\w+[^]{0,80}\bbalance\b/iu;
const OPENING =
  /\b(?:opening|beginning|starting|initial)\b|\b(?:had|began|started)\s+(?:(?:with|at|off|only|about|exactly)\s+){0,2}[$\u20ac\u00a3\u20b9]?\d/i;
const EQUALS = new RegExp(
  `(?:^|[\\s,;:(\u2014\u2013-])(?:or|i\\.e\\.,?|(?:which|this|it|that)(?:\\s+(?:is|was|makes|equals|means|gives|comes\\s+to|amounts\\s+to|costs|represents)|['\u2019]s)|makes|making|giving|gives|equal(?:s|l?ing)|equal\\s+to|=|com(?:es|ing)\\s+(?:out\\s+)?to|amount(?:s|ing)\\s+to|works?\\s+out\\s+(?:to|at)|adds?\\s+up\\s+to|yields?|raising|earning|spending|costing|(?:after\\s+an?|(?:discount|rebate|reduction|deduction)\\b[^;]{0,40}?\\bafter\\s+(?:the|this|that))\\s+[^.;]{0,24}?\\b(?:discount|rebate|reduction|deduction)\\b,?(?:\\s+${W}){1,4}?\\s+(?:is|are|was|costs?|pays?))(?:\\s*,)?(?:\\s+(?:increase|raise|rise|decrease|drop|discount|deposit|payment|fee|cost|price|bonus|tip|tax))?${LINK}`,
  'iu'
);
const TAKES = new RegExp(
  `\\b(?:took|takes?|lasts|lasted|lasting|taking|spanning|long)\\b(?:\\s+(?!(?:and|or|if)\\b)${W}){0,3}?${LINK}`,
  'iu'
);
// "so a $100 product costs $80": the last figure is the result
const SO = /\b(?:so|thus|hence|therefore|means|meaning)\b[^.;!?]*$/i;
const AGAIN =
  /\b(?:so|thus|hence|therefore)\b[^.;,!?]*?\s(?!(?:the|and|for|about|only|exactly|total)\b)(\p{L}{3,})\s*$/iu;
const CLAUSE = /^(?:[^.;!?]|\.(?=\d))*/;
const HAS = new RegExp(
  `\\b(?:has|have|had|own|owns|got|there\\s+(?:are|were|is)|makes?|leaves?|leaving|remain)\\b${LINK}`,
  'iu'
);
const SUMS = new RegExp(
  `\\b(?:(?:that|this)(?:['\u2019]s|\\s+(?:is|was|makes?|gives))|which\\s+makes|making)${LINK}`,
  'iu'
);
const COMPARED = new RegExp(
  `^(?:\\s+(?!(?:and|or|for|of)\\b)${W}){0,2}?\\s+(?:more|less|fewer|higher|lower|short|apart|older|younger|later|earlier|longer|shorter|cheaper|(?:over|under)\\s+(?:the\\s+|our\\s+|my\\s+)?(?:budget|limit|cap|average|target|plan|estimate))\\b(?!\\s*[.,;]?\\s*$)`,
  'iu'
);
const REST = new RegExp(
  `\\b(?:remain(?:s|ing|der)?|balance|rest|left|leav(?:es|ing)|outstanding|still\\s+ow(?:es|ed|ing))\\b(?:\\s+(?!and\\b)${W}){0,3}?${LINK}`,
  'iu'
);
const REST_AFTER = new RegExp(`^(?:\\s+(?!(?:and|or)\\b)${W}){0,2}?\\s*(?:remain(?:s|ing)?|left|outstanding)\\b`, 'iu');
// "Over 12 months, the total is $24,000" and "$24,000 over 12 months", but not "it lasted over 12 months"
const SPREAD =
  /(?:^|[.;!?,]\s+|\d\s+(?:\w+\s+)?|\b(?:paid|payable|due|spread|spent|earn(?:s|ed)?|sav(?:es|ed)|billed|total)\s+)over\s+(?:(?:the|a|next|last|past|first|period|of)\s+)*$/i;
const INTEREST = /\b(?:APR|APY|rate|interest|yield|coupon)\b/i;
const LIMIT =
  /\b(?:within|after|in|net|every|before|for\s+at\s+least|at\s+least|no\s+more\s+than|up\s+to|those|these|next|last|first)\s*(?:the\s+(?:first|next|last)\s+)?$/i;
// the last one in "In addition to the salary, the monthly rent is $2,000"
const PAY = /^[^]*\b(rent|salar|wage|stipend|retainer)(?:y|ies|s)?\b/i;
// what may make a year cost more or less than twelve months
const CHANGES =
  /\b(?:free|waive\w*|abate\w*|holiday|pro-?\s?rat\w*|concession|discount\w*|increas\w*|rais\w*|escalat\w*|step\w*|new|old|former\w*|previous\w*|current\w*|last|next|now|then|was|were|first|second|third|after|from|until|bonus\w*|plus|gross|net|before|base|basic|total|includ\w*|exclud\w*|half|part-?\s?time|allowance\w*|tax\w*|promo\w*|introductory|special\s+(?:\w+\s+)?(?:offer|price|rate|rent|salary|fee|deal)|reduced|teaser|upfront|(?:in\s+)?advance|early)\b/i;
const TIMES = /^\s*(?:times|x|\u00d7)\b/i;
const ORDINAL = /^(?:first|second|third|half|quarter|\p{L}+(?:th|st|nd|rd))$/iu;

/** The figures of a passage that are no dates and no times of day, also the small ones and those in words. */
function figures(t) {
  const days = namedDays(t);
  const aside = asides(t);
  const taken = (from, to, list) => list.some((q) => q.start < to && from < q.end);
  const out = quantities(t).filter(
    (q) =>
      q.kind !== 'date' &&
      !taken(q.start, q.end, days) &&
      !/^(?::\d|\s*[ap]\.?m\b)/i.test(t.slice(q.end)) &&
      !/\d:$/.test(t.slice(0, q.start))
  );
  const add = (m) => {
    const q = !aside(m.index) && !taken(m.index, m.index + m[0].length, [...out, ...days]) && readQuantity(m[0]);
    if (q) out.push({ ...q, raw: m[0], start: m.index, end: m.index + m[0].length });
  };
  for (const m of t.matchAll(
    new RegExp(`(?<![\\p{L}\\d-])(?:${WORDS})(?:\\s+per\\s?cent)?(?![\\p{L}\\d]|-\\p{L})`, 'giu')
  ))
    if (!ORDINAL.test(m[0])) add(m);
  // `quantities` leaves out small numbers without a unit
  for (const m of t.matchAll(/(?<![\w.,$€£%:/(-])\d(?![\w:/%)]|[.,]\d|\s*[ap]\.?m\b|-(?!\p{L}))/giu)) add(m);
  out.sort((x, y) => x.start - y.start);
  return out.filter((q, i) => {
    const next = out[i + 1];
    // "five (5)" and "Ten Dollars ($10)" are one figure. When the two differ, nobody knows which.
    const twice =
      next &&
      BRACKET.test(t.slice(q.end, next.start)) &&
      /^\s*\)/.test(t.slice(next.end).replace(/^[\s\w-]{0,20}(?=\))/, ''));
    if (twice && next.value !== q.value) next.rough = true;
    // "Line 8 of the form", "Turbine 4 remains", "IEEE 1547", and the number of a paragraph
    const [pre, post] = [t.slice(Math.max(0, q.start - 40), q.start), t.slice(q.end)];
    const label =
      q.kind === 'number' &&
      (
        NUMBERED.test(pre) ||
        OF_CHARGES.test(pre) ||
        LISTED.test(t.slice(0, q.start)) ||
        NAMED.test(pre) ||
        // also "Ten, this agreement is signed in six copies"
        (
          /^\W*$/.test(pre) &&
          (/\d/.test(q.raw) ? /^[.)]\s/ : /^[.),:]\s/).test(post)
        )
      );
    return !twice && !label;
  });
}

const BRACKET =
  /^\s*(?:(?:and\s+(?:no|00)\/100\s+)?(?:(?:US|U\.S\.|United\s+States)\s+)?(?:dollars?|euros?|pounds?|rupees|per\s?cent|days?|weeks?|months?|years?|hours?|shares|units)\s*)?\($/i;
const NUMBERED =
  /\b(?:tier|phase|section|sections|no|nos|number|level|class|series|line|lines|item|type|step|exhibit|part|article|clause|schedule|option|version|stage|lot|group|zone|category|round|form|chapter|table|page|pages|paragraph|note|site|building|room|floor|suite|apartment|apt|day|week|month|year|question|figure|model|route|highway|rule|chapter|title|top|age|aged|row|column|claim|tranche)\.?\s*#?$/i;
// "Count 1 and $400 for Count 2", but not "we count 5 people"
const OF_CHARGES = /\bCounts?\s+$/;
const NAMED =
  /(?:[^.!?:;\s]\s+|\()(?!(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May|June|July|August|September|October|November|December|I\b|Total\b)\p{Lu}[\p{L}.]*\s+#?$|\b\p{Lu}{2,}\s+$/u;
// "Sections 4.02, 7.05, 9.03, and 12.01"
const LISTED =
  /\b(?:sections|articles|clauses|paragraphs|items|rules|exhibits|schedules|lines|pages|rows|columns|claims|phases|tranches|nos\.?)\s+(?:[\w.()]{1,10}(?:,\s*(?:and\s+|or\s+)?|\s+(?:and|or|to|through)\s+))+$/i;
// "$205,000-$350,000", "from 5 to 7"
const RANGE = /^\s*(?:-|\u2013|\u2014|to|through)\s*$/i;
const OPERATOR = /^\s*(?:[+\u00d7*\u00f7=]|[-\u2212\u2013x/]\s*(?=[$\u20ac\u00a3\u20b9(\d]))/;
const CLOCK = /(?<![\d:.,])(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*[ap]\.?m\b/gi;
const JOURNEY = /\b(?:flights?|fl(?:y|ies|ew)|plane|time\s+zones?|[ECMP][SD]T|GMT|UTC)\b/i;
const OUTSIDE = /\b(?:before|after|prior\s+to|(?:earlier|later)\s+than)\s+$/i;
const LATE = new RegExp(
  `\\b(?:expir\\w*|end(?:s|ed|ing)?|clos(?:es?|ed|ing)|finish\\w*|until|till|by)\\s+(?:(?:at|on|by)\\s+)?$|${OUTSIDE.source}`,
  'i'
);
/** "from 9:00 AM to 5:00 PM, a total of 10 hours": the hours between the only two times of a text. */
export function clock(t, x) {
  if (!['hour', 'minute'].includes(x.time) || (x.per && x.per !== 'day') || JOURNEY.test(t)) return null;
  const all = [...t.matchAll(CLOCK)].map((m) => ({
    ...readQuantity(m[0]),
    raw: m[0],
    start: m.index,
    end: m.index + m[0].length
  }));
  if (all.length !== 2 || new Set(namedDays(t).map((d) => d.weekday ?? d.raw)).size > 1) return null;
  const [b, c] = all;
  // "a window that expires at 2:00 PM", "prior to 2:30 PM"
  if (LATE.test(t.slice(0, b.start)) || OUTSIDE.test(t.slice(0, c.start))) return null;
  const span = `${c.value <= b.value ? '24+' : ''}c-b`;
  return {
    formula: x.time === 'hour' ? span : `(${span})*60`,
    parts: { b, c },
    premise: 'The two times are the beginning and the end.'
  };
}

/** Every figure of a passage with its unit, what it is counted for, and what the words beside it call it. */
export function measured(source) {
  const t = flat(source);
  const list = figures(source).map((q) => {
    const before = t.slice(Math.max(0, q.start - 90), q.start);
    const sentence = before.replace(/^[^]*[.!?;]\s+(?=\p{Lu})/u, '');
    const after = t.slice(q.end, q.end + 70);
    const run = NOUNS.exec(after) ?? LABEL.exec(sentence);
    const nouns = (run?.[1] ?? '').trim().split(/[\s-]+/).filter(Boolean).map(singular).filter((w) => !FILLER.test(w));
    const money = q.kind === 'number' && /^(?:dollar|euro|pound|rupee|buck)$/.test(nouns[0]);
    // "one third" of a bill
    const share = q.kind === 'number' && q.value > 0 && q.value < 1 && !/\d/.test(q.raw);
    const kind = money ? 'money' : share ? 'percent' : q.kind;
    const time = kind === 'number' ? nouns.map((w) => TIME[w]).find(Boolean) : undefined;
    const each = EACH_OF.test(sentence);
    return {
      ...q,
      kind,
      nouns: kind === 'number' ? nouns : [],
      time,
      each,
      rough: q.rough && !(time && SPREAD.test(before)),
      interest: kind === 'percent' && INTEREST.test(sentence + after.slice(0, 20)),
      wage: kind === 'money' ? PAY.exec(sentence)?.[1].toLowerCase() : undefined,
      ...cues(t, before, sentence, after, time),
      per: per(kind, sentence, after, run)
    };
  });
  // "Each floor has 6 apartments" is six per floor if the text counts floors, and "4 investors who each paid" is per
  // investor
  for (const q of list) {
    if (!q.per || q.per.unit) continue;
    const counted = list.filter((n) => n !== q && n.kind === 'number' && !n.time && n.nouns.length);
    const named = counted.find((n) => q.per.words.some((w) => n.nouns.includes(w)));
    // "3 chairs at $120 each and 2 desks at $300 each"
    const nearest = counted.findLast((n) => n.start < q.start) ?? counted[0];
    q.per = named ? q.per.words.find((w) => named.nouns.includes(w)) : q.per.sure ? nearest?.nouns.at(-1) : undefined;
  }
  for (const [i, q] of list.entries()) {
    const next = list[i + 1];
    if (next && RANGE.test(t.slice(q.end, next.start))) q.rough = next.rough = true;
    if (/~\s*$/.test(t.slice(0, q.start))) q.rough = true;
    q.first = !!next && /\bfrom\s+$/i.test(t.slice(0, q.start)) && /\bto\s+$/i.test(t.slice(q.end, next.start));
    if (q.per?.unit) q.per = q.per.unit;
    const rest = q.end + CLAUSE.exec(t.slice(q.end))[0].length;
    q.so ||= SO.test(t.slice(0, q.start)) && !(next?.start < rest);
    // "I read 20 pages on Saturday and 30 on Sunday, so I read 60 pages"
    const verb = q.so && AGAIN.exec(t.slice(0, q.start));
    q.again = !!verb && new RegExp(`\\b${verb[1]}\\b`, 'iu').test(t.slice(0, verb.index));
    q.has ||= q.again;
  }
  return list;
}

/** What a figure is counted for: a unit of time, or words that may name a thing the text counts. */
function per(kind, sentence, after, run) {
  if (kind === 'percent') return undefined;
  const m = PER.exec(after) ?? (run && PER.exec(after.slice(run[0].length)));
  // "8 hours a day", but not "2 nm steps across a total range"
  const loose = m && !PER.test(after) && /^\s*an?\s/i.test(m[0]) && !TIME[singular(m[1])];
  const words = loose ? [] : (m?.slice(1).filter(Boolean).map(singular) ?? []);
  const unit = words.map((w) => TIME[w]).find(Boolean) ?? EVERY[RATE_AFTER.exec(after)?.[1].toLowerCase()];
  if (unit) return { unit };
  const is = kind === 'money' && RATE_IS.exec(after);
  if (is) return { unit: EVERY[is[1]?.toLowerCase()] ?? TIME[singular(is[2] ?? '')] };
  if (words.length) return { words, sure: true };
  const ly = kind === 'money' && EVERY[RATE_BEFORE.exec(sentence)?.[1].toLowerCase()];
  if (ly) return { unit: ly };
  if (APIECE.test(after) || (run && APIECE.test(after.slice(run[0].length)))) return { words: [], sure: true };
  // "Each day runs 8 hours", "each ticket costs $20"
  const each = EACH.exec(sentence)?.[0].split(/\s+/).filter(Boolean).map(singular);
  const every = /^(?:each|every)$/.test(each?.[0]) && TIME[each[1]];
  return every ? { unit: every } : each && { words: each, sure: EACH_OF.test(sentence) };
}

function cues(t, before, sentence, after, time) {
  // "which is $50 more than last year"
  if (COMPARED.test(after)) return { limit: !!time && LIMIT.test(before) };
  return {
    sums: SUMS.test(before),
    // "shares outstanding of 12,500,000": the words before say what it counts
    named: /(?:\b(?:of|is|was|are|were|be)|[:=])\s*$/i.test(before),
    // "Total: $14,250,000 + $7,125,000 = $21,375,000" gives the total last
    total: !OPERATOR.test(after) && !NO_TOTAL.test(before) && !LEFT_OVER.test(after) && (TOTAL.test(sentence) || TOTAL_AFTER.test(after)),
    equals: EQUALS.test(before),
    so: TAKES.test(sentence),
    has: HAS.test(sentence),
    rest: (REST.test(sentence) || REST_AFTER.test(after)) && (OPENING.test(t) || !CLOSING.test(t)),
    limit: !!time && LIMIT.test(before),
    factor: TIMES.test(after)
  };
}

const made = (a, b) => (a === b ? 1 : MADE_OF[`${a} ${b}`]);
/** How often an amount for one unit of time fits into another unit: "*12", "/12" or nothing. */
const change = (from, to) => {
  if (from === to) return '';
  return made(to, from) ? `*${made(to, from)}` : made(from, to) ? `/${made(from, to)}` : null;
};
const times = (k) => (k ? (k[0] === '*' ? +k.slice(1) : 1 / k.slice(1)) : 1);
// "3 textbooks and 5 notebooks, 9 items in total"
const ANY =
  /^(?:item|thing|person|piece|unit|product|object|animal|pet|fruit|vehicle|staff|good|drink|member|guest|marble|order|sibling|child|kid)$/;
/** Two figures that count the same thing. */
export const alike = (a, b) => {
  // "We have $100 and spend 30"
  const bare = (q) => q.kind === 'number' && !q.nouns.length && !q.named;
  if (a.kind !== b.kind) return (a.kind === 'money' && bare(b)) || (b.kind === 'money' && bare(a));
  if (a.kind !== 'number') return true;
  if (!a.nouns.length || !b.nouns.length) return true;
  return a.time || b.time ? a.time === b.time : a.nouns.some((w) => b.nouns.includes(w));
};

/** The numbers that go with an amount per something. */
function partners(rate, counts) {
  return counts.flatMap((n) => {
    if (n.kind !== 'number' || n.limit || n.factor) return [];
    // "8 hours a day, 5 days a week"
    if (n.per) return rate.time && n.time === rate.per && n.per !== rate.per ? [{ n, k: '' }] : [];
    if (n.nouns.includes(rate.per)) return [{ n, k: '' }];
    if (!n.time || !Object.values(TIME).includes(rate.per)) return [];
    const k = change(rate.per, n.time);
    const unsure = UNSURE_RATE.some((x) => x === `${rate.per} ${n.time}` || x === `${n.time} ${rate.per}`);
    return k === null || unsure ? [] : [{ n, k }];
  });
}

// "$720,000 in the bank and a burn of $60,000 per month are 12 months of runway"
const LASTS = /\b(?:runway|burn\w*|lasts?|enough|pa(?:y|id)\s+off)\b/i;
const AT = /^[^.;,\d]{0,20}\b(?:at|for|x|@)\s+(?:a\s+(?:rate|price)\s+of\s+)?$/i;
const WAGE = /\b(?:salar\w+|wages?|rent|earn\w*|income|stipend|compensation|makes?)\b/i;
const PLUS =
  /\b(?:plus|tax|vat|gst|tip|gratuity|surcharge|mark-?up|interest|increas\w*|rais\w*|ris\w*|rose|higher|gr[eo]w\w*)\b|\+/i;
const MINUS =
  /\b(?:discount\w*|off|less|minus|rebate|decreas\w*|reduc\w*|cut|drop\w*|fall\w*|fell|lower\w*|declin\w*|sale)\b/i;
const TAKEN =
  /\b(?:less|minus|los[et]s?|spen[dt]s?|eats?|ate|sold|sells?|paid|pays?|gave|gives?|giving|used?|uses|withdr\w+|quit|left|leaves?|fired|returned|deduct\w*|fewer|took|takes?|taken|donat\w+)\b/i;
const WITHIN =
  /\bof\s+(?:which|whom|these|those|them)\b|\bthereof\b|\b(?:reduced|increased|raised|lowered|cut|changed|revised|amended|adjusted|corrected|updated|converted|restated|reflected|reported|recorded|shown|stated|listed|rounded|booked)\s+(?:down\s+|up\s+)?(?:as|at|to|from)\b/i;
const OF_THEM = /\b(?:of|from|out\s+of)\s+(?:(?:the|its|our|my|his|her|their|these|those)\s+)?$/i;

/**
 * The one way in which other figures lead to `x`, as { formula, parts, premise, percent }. Nothing when the units leave
 * no way, or more than one. `between(a, b)` gives the words from one figure to the next, `words` are those of the text.
 */
export function working(x, others, between, words) {
  const parts = {};
  const name = (q) => {
    const n = 'bcdefghijklmnop'[Object.keys(parts).length];
    parts[n] = q;
    return n;
  };
  const found = (formula, premise, more) => ({ formula, parts, premise, ...more });
  const percents = others.filter((q) => q.kind === 'percent');
  const factors = others.filter((q) => q.factor);
  const counted = others.filter((q) => q.kind !== 'percent' && !q.factor);
  const counts = counted.length === 1 ? counted : counted.filter((q) => !q.limit);
  // an amount per hour with its hours
  const terms = [];
  const used = new Set();
  for (const r of counts.filter((q) => q.per)) {
    let all = partners(r, counts.filter((n) => !used.has(n)));
    // "6 hours at $200 per hour and 3 hours at $100 per hour"
    if (all.length > 1) all = all.filter(({ n }) => n.end < r.start && AT.test(between(n, r)));
    if (all.length > 1) return null;
    if (!all.length) continue;
    const [{ n, k }] = all;
    used.add(r).add(n);
    const value = n.value * r.value * times(k);
    terms.push({
      ...r,
      value,
      per: n.per,
      product: true,
      at: Math.min(r.start, n.start),
      write: () => `${name(n)}*${name(r)}${k}`
    });
  }
  // "with three 5-year renewal terms"
  for (const [i, q] of counts.entries()) {
    const r = counts[i + 1];
    if (!r || used.has(q) || used.has(r) || q.kind !== 'number' || q.time || !/^\s+$/.test(between(q, r))) continue;
    used.add(q).add(r);
    const value = q.value * r.value;
    terms.push({ ...r, value, product: true, at: q.start, write: () => `${name(q)}*${name(r)}` });
  }
  for (const q of counts) if (!used.has(q)) terms.push({ ...q, at: q.start, write: () => name(q) });
  terms.sort((a, b) => a.at - b.at);
  if (!terms.length || terms.length > 7 || percents.length > 1 || factors.length > 1) return null;
  const [t, u] = terms;
  const says = x.equals || x.total || x.so || x.each;
  const same = (a) => alike(a, x) && a.per === x.per;

  if (x.kind === 'percent') return null;
  if (factors.length)
    return terms.length === 1 && !percents.length && same(t) && says
      ? found(`${name(factors[0])}*${t.write()}`, 'The figures belong to one calculation.')
      : null;
  if (percents.length) {
    // "8% of $1,000,000, which is $80,000 per year"
    const yearly = alike(t, x) && !t.per && x.per === 'year';
    if (terms.length > 1 || !(same(t) || yearly) || !(says || x.rest)) return null;
    // "APR: 6.42%. Term: 68 months. Remaining: 55 months."
    if (x.rest && percents[0].interest) return null;
    const base = t.write();
    const p = name(percents[0]);
    const [b, v] = [t.value, percents[0].value];
    const gap = between(t, percents[0]) + between(percents[0], x);
    const more = PLUS.test(gap) && x.value > b;
    const less =
      x.rest ||
      (MINUS.test(gap) && x.value < b && Math.abs(x.value - b * (1 - v)) < Math.abs(x.value - b * v));
    const formula = more ? `${base}*(1+${p})` : less ? `${base}*(1-${p})` : `${p}*${base}`;
    return found(formula, 'The percentage is counted on the other amount.', {
      percent: more ? 'plus' : less ? 'less' : 'of'
    });
  }
  if (terms.length === 1) {
    if (t.product) return same(t) && says ? found(t.write(), 'The figures belong to one calculation.') : null;
    // "The rent is $2,000 per month. The yearly rent is $26,000."
    const twin = x.named && x.wage && x.wage === t.wage && !CHANGES.test(words);
    if (!(x.equals || x.so || twin)) return null;
    // "$2,000 a month, or $26,000 a year"
    const byTime = [t, x].every((q) => Object.values(TIME).includes(q.per)) && alike(t, x) && change(t.per, x.per);
    if (byTime) {
      // "$20 per month or $200 per year": a year may cost less than twelve months, but not more
      const due = t.value * times(byTime);
      const cheaper = !near(due, x.value) && x.value < due === (byTime[0] === '*') && !WAGE.test(words);
      return cheaper && /\bor\s*$/i.test(between(t, x))
        ? null
        : found(`${t.write()}${byTime}`, 'Both figures state the same amount, for two lengths of time.');
    }
    // "two weeks, which is 15 days", "24 months, i.e. 3 years"
    const lengths =
      x.equals &&
      t.time &&
      x.time &&
      t.time !== x.time &&
      ![t, x].some((q) => q.per || q.working) &&
      // "24 months, or 2 years", but not "1 hour's notice or 30 minutes after it"
      !/(?<!^\s*\S+,)\s+or\s*$/i.test(between(t, x));
    const [more, less] = lengths ? [made(t.time, x.time), made(x.time, t.time)] : [];
    if (!more && !less) return null;
    return found(`${t.write()}${more ? `*${more}` : `/${less}`}`, 'Both figures state the same length of time.');
  }
  if (terms.length === 2 && says) {
    // "a bill of $450 for 6 people, each owes $80" and "45 pages, at 15 pages per hour, took 4 hours"
    const last = !u.per && (t.per || (u.kind === 'money' && t.kind === 'number'));
    const [a, b] = last ? [u, t] : [t, u];
    const shared = alike(a, x) && !a.per && x.per && b.nouns.includes(x.per) && !b.per;
    const paced =
      !a.per &&
      !x.per &&
      b.per &&
      alike(a, b) &&
      (a.nouns.length || LASTS.test(words)) &&
      (b.per === x.time || x.nouns.includes(b.per));
    if (shared || paced) return found(`${a.write()}/${b.write()}`, 'The figures belong to one calculation.');
    // "The filing fee is $350. I'm filing 4 documents, so the total cost is $1,050."
    // but not "We are 5 lawyers. The deposit is $100,000 and the total price is $1,000,000."
    const due = x.total && (x.so || x.equals) && !x.per && x.kind === 'money' && a.kind === 'money' && !a.per;
    if (due && b.kind === 'number' && !b.per)
      return found(`${b.write()}*${a.write()}`, `The amount is due for every ${b.time ?? b.nouns.at(-1) ?? 'one'}.`);
  }
  const any = (x.total || x.sums || (x.has && x.so)) && x.kind === 'number' && x.nouns.some((w) => ANY.test(w));
  // "20 vacation days per year": what one has to spend
  const own = (q) => q.per === x.per || (!x.per && q.per === 'year' && q.time === 'day' && x.has);
  // "Revenue grew from $22.1 million in 2021 to $73.4 million in 2023": the years between have figures too
  if (terms.some((q) => q.first)) return null;
  const listed = terms.every((q) => own(q) && (alike(q, x) || (any && q.kind === x.kind && !q.time)));
  if (!listed) return null;
  if (x.rest) {
    // "15 families here and 12 there, with the remaining 4 in a third group": nobody says how many there are in all
    const whole = TAKEN.test(between(t, u ?? x)) || OF_THEM.test(words.slice(0, Math.max(0, words.indexOf(t.raw))));
    const left = terms.reduce((n, q, i) => (i ? n - q.value : q.value), 0);
    // "$200 million outstanding in December and $193 million outstanding in March": a rest is not taken off again
    return whole && left >= 0 && !terms.slice(1).some((q) => q.rest)
      ? found(terms.map((q) => q.write()).join('-'), 'Nothing else was added or taken off.')
      : null;
  }
  // "$48 million, of which $9 million": the one is a part of the other. "$9 million was cut to $8 million": it is gone.
  const within = terms.some((q, i) => q.total || (i && WITHIN.test(between(terms[i - 1], q))));
  if (x.total && ONE_MORE.test(between(terms.at(-1), x))) return null;
  if (x.total || (x.sums && terms.length > 1))
    return within ? null : found(terms.map((q) => q.write()).join('+'), 'These are all the parts of the total.');
  if (!(x.has && (x.so || x.equals) && (x.kind === 'number' || x.again))) return null;
  const signs = terms.map((q, i) => (i && TAKEN.test(between(terms[i - 1], q)) ? '-' : i ? '+' : ''));
  return found(terms.map((q, i) => signs[i] + q.write()).join(''), 'Nothing else was added or taken off.');
}

const MULTIPLES = [2, 3, 4, 5, 6, 7, 12, 20, 21, 22, 24, 30, 48, 50, 52, 60, 250, 260, 360, 365];
const REPEATED =
  /\b(?:twice|thrice|double\w*|triple\w*|half|dozen|both|pair|couple|(?:an?|per|each|every|the)\s+(?:day|week|month|year|hour|quarter)|every|daily|weekly|monthly|yearly|annual\w*|hourly|weekdays?|weekends?)\b/i;
export const near = (x, y) => Math.abs(x - y) <= 0.01 * Math.max(Math.abs(x), Math.abs(y));

/**
 * Whether any other way of reckoning with the figures leads to `x`. Whatever a writer may have had in mind counts:
 * every sum, difference, product and quotient, and "a week" or "twice" as a hidden factor. Where things are only
 * `added`, no factor is hidden.
 */
export function reached(x, others, words, added) {
  const hits = (v) => near(v, x.value);
  const one = others.map((q, i) => ({ v: q.value, uses: [i], q }));
  const free = (a, b) => !a.uses.some((i) => b.uses.includes(i));
  // classes times classes are nothing
  const mix = (a, b) => [a, b].some((q) => q.kind === 'percent' || q.factor || q.per) || !alike(a, b);
  const two = (added ? [] : one).flatMap((a) =>
    one.filter((b) => b !== a && mix(a.q, b.q)).flatMap((b) => {
      const uses = [...a.uses, ...b.uses];
      const more = b.q.kind === 'percent' ? [a.v * (1 + b.v), a.v * (1 - b.v)] : [];
      return [
        ...[a.v * b.v, ...more].map((v) => ({ v, uses })),
        ...(b.v ? [{ v: a.v / b.v, uses, by: true }] : [])
      ];
    }));
  const three = two.flatMap((a) =>
    one.filter((b) => free(a, b)).flatMap((b) => [a.v * b.v, ...(b.v ? [a.v / b.v] : [])]));
  const timed =
    !added &&
    (REPEATED.test(words) || others.some((q) => Object.values(TIME).includes(q.per) || (q.time && q.time !== x.time)));
  // "12 tickets and 4 friends, each gets 4 tickets": the number of friends is no excuse
  const fits = [...one.filter((a) => alike(a.q, x)), ...two];
  if (fits.some((a) => hits(a.v)) || three.some(hits)) return true;
  if (timed && fits.some((a) => !a.by && MULTIPLES.some((k) => hits(a.v * k) || hits(a.v / k)))) return true;
  const terms = [...one, ...two].slice(0, 200);
  if (terms.some((a, i) => terms.some((b, j) => i !== j && free(a, b) && (hits(a.v - b.v) || hits(a.v + b.v)))))
    return true;
  const sums = (i, s, n) =>
    (n > 1 && hits(s)) ||
    (
      i < one.length &&
      (sums(i + 1, s, n) || sums(i + 1, s + one[i].v, n + 1) || (n > 0 && sums(i + 1, s - one[i].v, n + 1)))
    );
  return sums(0, 0, 0);
}
