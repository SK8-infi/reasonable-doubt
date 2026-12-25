// Dates that a sentence works out itself: "8 December 2025 (120 days before 10 April 2026)", "unpaid for more than 90
// days after 10 July 2023, it gave notice on 1 October 2023". The kernel uses this file, so it reads only forms that
// leave no choice.
import { showDate, fromDay, upTo } from './quantity.js';
import { WORDS, wordsToNumber } from './words.js';
import { reach } from './calendar.js';
import { namedDays, inYears, WEEKDAYS } from './named-days.js';

const COUNT = `(?<![\\d.,$€£₹-])(?<n>\\d{1,4}|${WORDS})(?:\\s*\\(\\s*(?<n2>\\d{1,4})\\s*\\))?[\\s-]+(?:(?<k>business|court|trading|working|banking)\\s+|(?:calendar|consecutive|full|clear|additional)\\s+)?(?<u>day|week|month|year)s?\\b['\\u2019]?`;
const PERIOD = new RegExp(
  `${COUNT}(?:\\s+(?:prior\\s+)?(?:written\\s+)?notice)?(?:\\s+(?:immediately|directly))?\\s+(?<dir>from|after|following|of|before|prior\\s+to|preceding|ahead\\s+of)\\b`,
  'giu'
);
// "the tenth anniversary of 1 June 2020" is ten years after it
const ANNIVERSARY = new RegExp(
  `(?<![\\p{L}\\d-])(?:the\\s+)?(?<n>${WORDS}|\\d{1,2}(?:st|nd|rd|th))(?:\\s*\\(\\s*(?<n2>\\d{1,2})(?:st|nd|rd|th)?\\s*\\))?[\\s-]+(?:year[\\s-]+)?(?<u>anniversary)\\s+(?<dir>of)\\b`,
  'giu'
);
// "signed on 5 March 2026, took effect two weeks later, on 26 March 2026" and "dated 1 May 2026, payable within 30
// days, that is by 15 June 2026": the day that is counted from stands before the period.
const LATER = new RegExp(
  `${COUNT}(?:\\s+(?<dir>later|afterwards?|thereafter|after\\s+(?:that|this|which)(?:\\s+(?:date|day))?|earlier|(?:before|prior\\s+to)\\s+(?:that|this|which)(?:\\s+(?:date|day))?|(?:before|prior|after)(?=\\s*[,(])))?(?![\\p{L}\\d])(?!\\s+(?:from|after|following|of|before|prior|preceding|ahead|notice|period|term)\\b)`,
  'giu'
);
const ORDINAL = /^(?:first|second|third|last|half|\p{L}+(?:th|st))$/iu;
const MIN =
  '(?:more\\s+than|in\\s+excess\\s+of|exceed(?:s|ed|ing)|over|longer\\s+than|greater\\s+than|at\\s+least|(?:not|no)\\s+(?:less|fewer)\\s+than|a\\s+minimum\\s+of|\\u2265|>)';
const MAX =
  '(?:within|inside(?:\\s+of)?|less\\s+than|fewer\\s+than|under|up\\s+to|(?:not|no)\\s+more\\s+than|a\\s+maximum\\s+of|at\\s+most|\\u2264|<)';
const LATEST = '(?:not|no)\\s+later\\s+than';
const EARLIEST = '(?:not|no)\\s+(?:earlier|sooner)\\s+than';
const ABOUT = '(?:approximately|approx\\.?|about|roughly|nearly|almost|around|some|circa|just|only|~)';
const LIMIT = new RegExp(
  `(?:\\b|(?<=[^\\p{L}]))(?:(?<min>${MIN})|(?<max>${MAX})|(?<latest>${LATEST})|(?<earliest>${EARLIEST})|(?<about>${ABOUT}))\\s*(?:exactly\\s+|the\\s+|a\\s+(?:period|term)\\s+of\\s+)?$`,
  'iu'
);
// the end of a sentence, a cell or an entry
const STOP = /[|\n;\u2022\u25cf]|[.!?][*_"'\u201d)\]]*\s+(?=[*_"'\u201c([]*\p{Lu})/u;
const LEADS =
  /^[*_)\]"\u201d'\s]*[,(:\u2014\u2013-]*\s*[*_]*(?:(?:being|which\s+(?:is|was)|that\s+is|i\.e\.,?|or|exactly|calculated\s+as|counting)\s+)?$/i;
// "11 July 2025 is three business days before 14 July 2025"
const IS = /^\s*(?:is|was|falls|fell|lies)\s+(?:exactly\s+|only\s+|just\s+)?$/i;
const ON_DAY = /\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,?\s*(?:the\s+)?$/i;
const GIVES =
  /^[*_)\]"\u201d'\s]*(?:[,(:=\u2014\u2013\u2192-]+\s*)*(?:(?:which|that|is|are|was|being|i\.e\.,?|or|and|therefore|thus|expir\w+|end(?:s|ed|ing)?|fall(?:s|ing)?|fell|lands?|runs?|until|through|by|on|(?:no|not)\s+later\s+than|to|deadline|due|yields?|gives?|equals?|would|will|be|the|date|of|so|hence|meaning|makes?|it|this|at\s+the\s+latest|on\s+or\s+before|=|\u2192)[\s,:*_=\u2192]*)*[*_]*$/i;
const HOLDS =
  /\b(?:assum\w+|based\s+(?:up)?on|if|(?<!\b(?:is|was|be|been|were|are)\s)given|using|measured\s+from|counted\s+from|calculated\s+from)\b/i;
// "The memo is due on Friday, July 11, 2025. This satisfies the rule that memos arrive at least three business days
// before the meeting (July 14)."
const BACK =
  /(?<=[.!?][*_"\u201d')\]]*\s+)(?:this|that|which|doing\s+so)\s+(?:\p{L}+\s+){0,2}?(?:satisf(?:y|ies|ied)|meets?|met|compl(?:y|ies|ied)\s+with|fulfil(?:l?s|led)?|honou?rs?|respects?|observes?|gives?|provides?|leaves?|allows?|ensures?|preserves?|is\s+(?:consistent|compliant|in\s+(?:line|compliance|accordance))\s+with)\b[^.!?|\n]*$/iu;
// "Send the memo by Friday, July 11, 2025. That is three business days before the meeting on Monday, July 14, 2025."
const THAT =
  /(?<=[.!?][*_"\u201d')\]]*\s+)(?:this|that|which|it)\s+(?:is|was|would\s+be|gives|leaves|makes)\s+(?:exactly\s+)?$/iu;
const FULL_STOP = /^[*_)"\u201d'\s]*(?:,?\s*(?:at|by)?\s*\d{1,2}(?:[:.]\d\d)?\s*[ap]\.?m)?[.!?][*_"\u201d')\]]*\s+$/i;
// what may stand between a period and the day it leads to
const UP_TO =
  /^[*_)\]"\u201d'\s]*[,(:=\u2192\u2014\u2013-]*\s*(?:(?:that\s+is(?:\s+to\s+say)?|i\.e\.,?|which\s+(?:is|was|means|falls|ends)|namely|meaning|so|hence|thus|therefore|or|being)\s*,?\s*)?(?:(?:due|payable|ending|ends|expiring|expires)\s+)?(?:(?:by|on|until|before|(?:no|not)\s+later\s+than|at\s+the\s+latest\s+(?:by|on))\s+)?(?:the\s+)?[*_]*$/i;
const SO = /\b(?:that\s+is|i\.e|which|namely|meaning|so|hence|thus|therefore|or|being|due|payable|end\w*|expir\w+)\b/i;
const WITHIN = /\b(?:within|in|after|for|net|of)\s+(?:a\s+(?:period|term)\s+of\s+|the\s+next\s+)?$/i;
const RESULT =
  /\b(?:day|week|month|year)s?['\u2019]?(?:\s+\d+)?\s*[,(:\u2014\u2013-]*\s*(?:(?:i\.e\.,?|that\s+is,?|by|on|until|before|ending)\s+)*$/i;
const DATED =
  /(?:\b(?:dated?|(?<!\bas\s)of|on|from|signed|issued|received|made|delivered|is|was|(?:dated|effective|made|signed|entered\s+into)\s+as\s+of)|[(:])\s*[*_]*(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,?\s+)?$/i;
const MORE = new RegExp(
  `^\\s*(?:\\([^()]*\\)\\s*)?,?\\s*(?:plus|and\\s+(?:a\\s+further|another|an\\s+additional))\\s+(?:\\d|an?\\b|${WORDS})`,
  'iu'
);
const AND = /^\s*(?:,|&|(?:,\s*)?(?:and|or))\s*$/i;
const WHICHEVER = /^[^.;]{0,60}?\b(?:whichever|if\s+(?:that\s+is\s+)?(?:earlier|later|sooner))\b/i;
/** "24 months from today or until 31 December 2027, whichever is earlier": two days on purpose. */
export const chosen = (between, after) => /\bor\b/i.test(between) && WHICHEVER.test(after.slice(0, 90));
const DAYS = { day: 1, week: 7, month: 30.44, year: 365.25 };

/** What a period says: how long it is, which way it points, and whether it is a limit. */
function measure(text, { g, start, end }) {
  const yearly = /anniversary/i.test(g.u);
  const n = g.n2 ? +g.n2 : /^\d/.test(g.n) ? parseInt(g.n, 10) : wordsToNumber(g.n);
  const unit = yearly ? 'year' : g.u.toLowerCase();
  const minus = /before|prior|preced|ahead|earlier/i.test(g.dir ?? '');
  if (
    !n ||
    n % 1 ||
    (!yearly && ORDINAL.test(g.n)) ||
    n * DAYS[unit] > 12000 ||
    (g.n2 && !/^\d/.test(g.n) && wordsToNumber(g.n) !== n)
  )
    return null;
  const lead = text.slice(Math.max(0, start - 45), start);
  const limit = LIMIT.exec(lead);
  const lim = limit?.groups ?? {};
  const head = lead.slice(0, limit?.index ?? lead.length);
  // "30 to 60 days", "an additional 30 days"
  if (
    /(?:\d|\b(?:to|or|and|plus|each|every|another|additional|further|first|last|next|initial))\s*[\u2013-]?\s*$/i.test(
      head
    ) ||
    /[\u2013-]$/.test(lead)
  )
    return null;
  const relation = lim.min
    ? 'min'
    : lim.max
      ? 'max'
      : lim.latest
        ? (minus ? 'min' : 'max')
        : lim.earliest
          ? (minus ? 'max' : 'min')
          : 'is';
  const at = start - lead.length + head.length;
  return { n, unit, minus, business: !!g.k, relation, about: !!lim.about, start, end, at };
}

const single = (d) => d.lo === d.hi;
/** In a leap year a term from 1 March still tends to end on the 28th. */
const lastOfFebruary = (stated, right) => /^28 February/.test(showDate(stated)) && right - stated === 2;
/** Where a period leads that is counted from a day. */
const ahead = ({ n, unit, minus, business }, v) => reach(v, minus ? -n : n, unit, business);
/** The pairs of days that two dates stand for, and only the first pair when both have a year. */
const pairsOf = (p, from, to) => inYears(from, to, (v) => ahead(p, v).want, p.business);
/** True when the period leads from one date to the other. */
const leads = (p, from, to) =>
  pairsOf(p, from, to).some(([a, b]) => {
    const r = ahead(p, a);
    return a !== b && b >= r.lo && b <= r.hi;
  });

/**
 * Compares the date that is stated with the one the period leads to. Null when the two do not belong together. Of two
 * dates without a year, every year has to disagree.
 */
function weigh(text, dates, p, from, to, relation, certain, plainly) {
  if (from.kind === 'weekday' || to.kind === 'weekday') return weekdays(p, from, to, relation, certain);
  if (!single(from) || !single(to)) return null;
  const all = pairsOf(p, from, to).map(([a, b]) =>
    compare(text, dates, p, { ...from, value: a }, { ...to, value: b }, relation, plainly));
  if (!all.length || all.some((x) => !x)) return null;
  const e = all.find((x) => x.ok) ?? all[0];
  // "31 March", when the page gives no year
  const bare = from.m && to.m ? (s) => s.replace(/(?<=\d \p{L}+) \d{4}\b/gu, '') : (s) => s;
  return {
    ...e,
    from,
    to,
    period: [p.start, p.end],
    start: Math.min(p.at, from.start, to.start),
    end: Math.max(p.end, from.end, to.end),
    relation,
    certain: certain && !p.about,
    title: bare(e.title),
    shown: bare(e.shown)
  };
}

function compare(text, dates, p, from, to, relation, plainly) {
  const { n, unit, minus, business, start, end } = p;
  if (from.value === to.value) return null;
  const r = ahead(p, from.value);
  const days = Math.abs(to.value - from.value);
  const behind = minus ? to.value > from.value : to.value < from.value;
  const whole = n * DAYS[unit] * (business ? 1.4 : 1);
  const slack = p.about ? Math.max(3, 0.1 * whole) : 0;
  if (behind) return null;
  // "six weeks before" tells a story and sets no deadline
  const loose =
    unit !== 'day' &&
    !business &&
    !/\b(?:deadline|due|expir\w*|no\s+later\s+than|until|through|must|end(?:s|ing)?|by)\b/i.test(
      text.slice(Math.max(0, to.start - 35), to.end + 20)
    ) &&
    days > (n - 0.5) * DAYS[unit] &&
    days < (n + (unit === 'week' && n > 4 ? 1 : 0.5)) * DAYS[unit];
  // a term that runs to the end of a month
  const monthly = unit === 'month' || unit === 'year';
  const sameMonth =
    monthly &&
    (showDate(r.want).slice(-8) === showDate(to.value).slice(-8) || lastOfFebruary(to.value, r.want));
  // nine months before the last day of February is the last day of May
  const monthEnds = sameMonth && [from.value, to.value].every((v) => fromDay(v + 1).d === 1);
  const early = to.value < r.lo - slack;
  const late = to.value > r.hi + slack;
  const short = minus ? late : early;
  const long = minus ? early : late;
  const ok = relation === 'is'
    ? !(early || late) || sameMonth || loose
    : (relation === 'min' ? !short : !long) || monthEnds;
  // "on 20 November (42 days after discovery of the 5 October designation on 9 October)": another date of the
  // sentence is the one that was counted from.
  if (
    !ok &&
    (relation === 'is' || p.open) &&
    dates.some(
      (d) =>
        d.start !== from.start &&
        d.start !== to.start &&
        single(d) &&
        Math.abs(d.start - start) <= (p.open ? 500 : 220) &&
        (p.open || !STOP.test(text.slice(Math.min(d.end, start), Math.max(d.start, end)))) &&
        leads(p, d, to)
    )
  )
    return null;
  // so far apart that the two do not belong together, unless the sentence says so in as many words
  const [least, most] = plainly ? [0.1, 10] : { min: [0.5, Infinity], max: [0, 1.6], is: [0.45, 2.2] }[relation];
  if (!ok && (days > most * whole || days < least * whole)) return null;
  const span = `${n} ${business ? 'business ' : ''}${unit}${n === 1 ? '' : 's'}`;
  const side = minus ? 'before' : 'after';
  const here = showDate(from.value);
  const there = showDate(to.value);
  // "10 business days before 17 July" is one day earlier when the 4th of July is not a business day. That matters
  // only when the stated date is the later one.
  const holiday = ok && business && minus && to.value > r.want && to.value <= r.plain;
  return {
    ok,
    holiday,
    off: Math.abs(to.value - r.want),
    title: holiday
      ? `${there} is ${span} ${side} ${here} only if a public holiday counts as a business day`
      : relation === 'is'
        ? `${span} ${side} ${here} is ${showDate(r.want)}, not ${there}`
        : `${there} is ${relation === 'min' ? 'less' : 'more'} than ${span} ${side} ${here}`,
    shown:
      `${here} ${minus ? 'minus' : 'plus'} ${span} is ${showDate(r.want)}; ` +
      `${there} is ${days} days ${side} ${here}`
  };
}

// a Monday with no federal holiday for a month before and after it
const PLAIN_MONDAY = 20192;
/**
 * "Friday is three business days before Monday" needs no date at all: counting back three business days from a Monday
 * never ends on a Friday, in whatever week.
 */
function weekdays(p, from, to, relation, certain) {
  const { n, unit, minus, business } = p;
  if (unit !== 'day' || (business && n > 20)) return null;
  const known = from.value !== undefined;
  if ((!known && from.kind !== 'weekday') || !single(from) || to.kind !== 'weekday') return null;
  const day = from.value ?? PLAIN_MONDAY + ((from.weekday + 6) % 7);
  const r = ahead(p, day);
  const week = Array.from({ length: 7 }, (_, i) => day + (minus ? -i - 1 : i + 1));
  const next = week.find((v) => fromDay(v).w === to.weekday); // the nearest one
  const reached = Array.from({ length: r.hi - r.lo + 1 }, (_, i) => fromDay(r.lo + i).w);
  const ok = relation === 'is'
    ? reached.includes(to.weekday)
    : (relation === 'min') === minus
      ? next <= r.hi
      : next >= r.lo;
  if (relation === 'max' && !ok) return null;
  const span = `${n} ${business ? 'business ' : ''}day${n === 1 ? '' : 's'}`;
  const side = minus ? 'before' : 'after';
  const here = known ? showDate(day) : WEEKDAYS[from.weekday];
  const there = WEEKDAYS[to.weekday];
  const right = WEEKDAYS[fromDay(r.want).w];
  const gap = Math.abs(next - day);
  return {
    start: Math.min(p.at, from.start, to.start),
    end: Math.max(p.end, from.end, to.end),
    from,
    to,
    period: [p.start, p.end],
    relation,
    certain: certain && !p.about && relation === 'is',
    ok,
    holiday: false,
    off: Math.abs(next - r.want),
    title: relation === 'is'
      ? `${span} ${side} ${here} is a ${right}, not a ${there}`
      : `${there} is less than ${span} ${side} ${here}`,
    shown:
      `${here} ${minus ? 'minus' : 'plus'} ${span} is ${right}; ` +
      `${there} is ${gap} day${gap === 1 ? '' : 's'} ${side} ${here}`
  };
}

const SPAN =/\b(?:period|time|interval|delay|gap|days)\b[^.;]{0,60}?\bbetween\b[^.;]{0,120}$/i;
const LASTS =
  /\b(?:is|was|constitut\w+|equal\w*|represent\w*|amount\w*|total\w*|compris\w+|lasted|spans?)\b[^.;\d]{0,60}$/i;
/** "The period between the notice of 18 March 2022 and the report on 12 September 2022 is a delay of 178 days." */
function spans(text, dates) {
  if (dates.length < 2 || !/\bbetween\b/i.test(text)) return [];
  return [...text.matchAll(new RegExp(COUNT, 'giu'))].flatMap((m) => {
    const [a, b] = dates.filter((d) => d.end <= m.index).slice(-2);
    if (!b || !single(a) || !single(b)) return [];
    if (!SPAN.test(text.slice(0, a.start)) || !/\band\b/i.test(text.slice(a.end, b.start))) return [];
    if (STOP.test(text.slice(a.end, m.index)) || !LASTS.test(text.slice(b.end, m.index))) return [];
    // "is 4 years, 8 months and 8 days"
    const rest = text.slice(m.index + m[0].length);
    if (/^\s*,?\s*(?:and\s+)?[\w-]+\s+(?:month|week|day)s?\b/i.test(rest)) return [];
    const p = measure(text, { g: { ...m.groups, dir: '' }, start: m.index, end: m.index + m[0].length });
    const e = p && !p.about && p.relation === 'is' && weigh(text, dates, p, a, b, 'is', true, true);
    return e ? [e] : [];
  });
}

/** Every date a sentence works out, as { start, end, from, to, n, unit, relation, certain, ok, shown }. */
export function deadlines(text) {
  if (!/\b(?:day|week|month|year)s?\b|\banniversary\b/i.test(text)) return [];
  const days = namedDays(text);
  const out = [];
  if (days.length < 2) return out;
  const dates = days.filter((d) => d.kind === 'date');
  const find = (re) => [...text.matchAll(re)].map((m) => ({ g: m.groups, start: m.index, end: m.index + m[0].length }));
  const periods = [...find(PERIOD), ...find(ANNIVERSARY)].sort((a, b) => a.start - b.start);
  const between = (a, b) => text.slice(a, b);
  const near = (d, from, most) =>
    d &&
    d.start - from <= most &&
    !STOP.test(between(from, d.start + 1)) &&
    !periods.some((p) => p.start >= from && p.start < d.start);
  const plain = (s) =>
    !/[(:/=]|\s[\u2013\u2014-]\s|\b(?:in\s+place\s+of|instead\s+of|rather\s+than|versus|vs)\b/i.test(s) &&
    !/\b(?:earlier|later|sooner|greater)\s+(?:of|to)\b|\bor\b/i.test(s) &&
    !/\b(?:anniversary|end|expiration|month|quarter)\s+(?:of|in\s+which)\b/i.test(s);
  // In "seven days before the meeting, asking for replies by 10 June" the date is not the day of the meeting.
  const names = (s) => plain(s) && !/\b(?:by|until|through)\s*[*_]*$|\b(?:request|ask|call|invit)ing\b/i.test(s);
  /** "1 May 2026 through 30 April 2027": the day is one end of a range that the text states itself. */
  const opens = (d) => {
    const next = days.find((x) => x.start >= d.end);
    return next &&
      /^\s*(?:through|to|until|till|[\u2013\u2014-])\s*(?:and\s+including\s+)?$/i.test(
        between(d.end, next.start).replace(ON_DAY, '')
      );
  };
  /** The words between a day and its neighbours. */
  const beside = (d, ...others) => {
    const left = others.map((x) => x.end).filter((x) => x <= d.start);
    const right = others.map((x) => x.start).filter((x) => x >= d.end);
    return (
      (left.length ? between(Math.max(...left), d.start) : '') +
      (right.length ? between(d.end, Math.min(...right)) : '')
    );
  };
  const either = (p, from, to) => chosen(beside(to, p, from), text.slice(Math.max(p.end, from.end, to.end)));
  const add = (p, from, to, relation, certain, plainly) => {
    if (opens(to) || either(p, from, to)) return;
    const e = weigh(text, dates, p, from, to, relation, certain, plainly);
    if (e) out.push(e);
  };
  /** The three days that follow a position, and the one before it. */
  const after = (list, at) => {
    const i = list.findIndex((d) => d.start >= at);
    return i < 0 ? [] : list.slice(i, i + 3);
  };
  const before = (list, at) => list.findLast((d) => d.end <= at);

  /** The forms that say outright which date is which. True when one of them was read. */
  function stated(p, list) {
    const { start, end, at, relation } = p;
    const [a, b, c] = after(list, end);
    const last = before(list, at);
    // "12 months after 1 September 2025 (1 September 2026) plus 180 days"
    if (a && MORE.test(text.slice(a.end, a.end + 60))) return true;
    // "45 days after 31 March, 30 June, 30 September and 31 December"
    if (b && AND.test(between(a.end, b.start)) && ((a.m && b.m) || (c && AND.test(between(b.end, c.start)))))
      return true;
    const lead = upTo(text, at);
    const says = (relation !== 'is' && BACK.exec(lead)) || THAT.exec(lead);
    const sentence = says && at - lead.length + says.index;
    const due = says && before(list, sentence);
    if (due && FULL_STOP.test(between(due.end, sentence)) && near(a, end, 90)) {
      // the sentence before ends with the date that "this" stands for
      add(p, a, due, relation, false);
      return true;
    }
    // "8 December 2025 (120 days before 10 April 2026)"
    if (
      near(a, end, 70) &&
      names(between(end, a.start)) &&
      !/\)/.test(between(end, a.start)) &&
      last &&
      at - last.end <= 25 &&
      (LEADS.test(between(last.end, at)) || IS.test(between(last.end, at))) &&
      !either(p, a, last)
    ) {
      // "31 March 2025 (being 18 months from 15 October 2024)": the bracket says nothing else
      const alone = /\(/.test(between(last.end, at)) && /^\s*\)/.test(text.slice(a.end));
      const plainly = alone || IS.test(between(last.end, at));
      add(p, a, last, relation, relation === 'is' || plainly, plainly);
      return true;
    }
    if (
      near(a, end, 70) &&
      plain(between(end, a.start)) &&
      b &&
      near(b, a.end, 45) &&
      GIVES.test(between(a.end, b.start).replace(ON_DAY, '')) &&
      !/^\s*(?:and|or|and\/or|to|through|until|[\u2013\u2014-])\s*$/i.test(between(a.end, b.start))
    ) {
      // "30 days after 3 February 2025 is 5 March 2025"
      const event =
        /\bon\s*[*_]*$/i.test(between(a.end, b.start)) &&
        !/expir|end|fall|fell|due|deadline|land/i.test(between(a.end, b.start));
      const plainly = /^\s*(?:is|was|=|equals|falls\s+on|will\s+be)\s*$/i.test(
        between(a.end, b.start).replace(ON_DAY, '')
      );
      add(p, a, b, relation === 'max' && !event ? 'is' : relation, relation === 'is', plainly);
      return true;
    }
    // "within 30 days of signing (12 July 2025, if signed on 12 June 2025)"
    if (
      near(a, end, 90) &&
      b &&
      near(b, a.end, 80) &&
      a.kind === 'date' &&
      HOLDS.test(between(a.end, b.start)) &&
      plain(between(end, a.start).replace(/[(:]/g, ' ')) &&
      !near(c, b.end, 60)
    ) {
      add(p, b, a, relation === 'max' ? 'is' : relation, false);
      return true;
    }
    return false;
  }

  /** "unpaid for more than 90 days after 10 July 2023, it gave notice on 1 October 2023" */
  function limited(p) {
    const { start, end, at, relation } = p;
    const [a, b] = after(dates, end);
    const last = before(dates, at);
    if (relation === 'is' || !near(a, end, 60) || !plain(between(end, a.start))) return;
    // another date of the sentence keeps the limit
    const met = (d) => weigh(text, dates, { ...p, about: false }, a, d, relation, false)?.ok;
    if (
      b &&
      near(b, a.end, 140) &&
      /\b(?:on|dated|by)\s*[*_]*$/i.test(between(a.end, b.start)) &&
      !(last && !STOP.test(between(last.end, at)) && met(last))
    )
      add(p, a, b, relation, false);
    else if (
      last &&
      at - last.end <= 140 &&
      !STOP.test(between(last.end, at)) &&
      /\b(?:on|dated|by)\s*[*_]*$/i.test(between(Math.max(0, last.start - 12), last.start)) &&
      !periods.some((x) => x.start > last.end && x.start < start)
    )
      add(p, a, last, relation, false);
  }

  /** "signed on 5 March 2026 and took effect two weeks later, on 26 March 2026": counted from the date before it. */
  function later(p, list) {
    const { start, end, at, relation } = p;
    const to = after(list, end)[0];
    const from = before(list, at);
    if (!to || !from || to.start - end > 40) return false;
    const gap = between(end, to.start).replace(ON_DAY, '');
    const path = between(from.end, at);
    if (!UP_TO.test(gap) || /[|\n;\u2022\u25cf]/.test(path + gap)) return false;
    // "within 30 days (14 November 2024) and an officer within 90 days (13 January 2025)": two deadlines side by side
    if (RESULT.test(between(Math.max(0, from.start - 60), from.start))) return false;
    // "for the 12 months ending 30 September" looks back
    if (/^\s*end(?:ing|ed)\b/i.test(gap)) return false;
    if (p.open !== 'away') {
      // a date in brackets says when something else is: "(trigger: 31 December 2025), over a term of 5 years ending
      // ..."
      const shut = path.search(/[()]/);
      if (shut >= 0 && path[shut] === ')') return false;
    }
    const ends = path.split(STOP).length - 1;
    if (ends > 1 || path.length > 220) return false;
    if (p.open !== 'away') {
      // "dated 1 May 2026, payable within 30 days, that is by 15 June 2026"
      const lead = between(Math.max(0, start - 40), start);
      const others = list.filter((d) => d.end <= at && d !== from && (ends || !STOP.test(between(d.end, at))));
      if (!WITHIN.test(lead) || !/[,(:=\u2192\u2014\u2013]|\p{L}/u.test(gap) || others.length) return false;
      if (!DATED.test(between(Math.max(0, from.start - 30), from.start))) return false;
    }
    add(p, from, to, relation === 'max' && (SO.test(gap) || !/\bon\s*$/i.test(gap)) ? 'is' : relation, false);
    return true;
  }

  for (const x of periods) {
    const p = measure(text, x);
    if (!p) continue;
    if (stated(p, dates)) continue;
    limited(p);
    if (days.length > dates.length && !out.some((e) => e.period[0] === p.start)) stated(p, days);
  }
  for (const x of find(LATER)) {
    const p = measure(text, x);
    if (p && !out.some((e) => e.period[0] === p.start))
      later({ ...p, open: x.g.dir ? 'away' : 'after' }, dates) ||
        later({ ...p, open: x.g.dir ? 'away' : 'after' }, days);
  }
  out.push(...spans(text, dates));
  return out;
}

const TERM =
  /\b(?:term|period|duration|length|lease|contract|agreement|limitations?|probation|warranty|subscription|policy|licen[cs]e|loan|internship|lasts?|lasted|runs?|valid)\b[^.;!?]{0,60}$/i;
const FOR = /\b(?:for|in|is|was|of|takes?|took)\s+(?:an?\s+|the\s+|exactly\s+|only\s+|just\s+)?$/i;
const TERM_AFTER =
  /^\s*(?:long\b|(?:term|period|lease|contract|agreement|warranty|internship|probation)\b|in\s+(?:the|this)\s+(?:term|period)\b)/i;
const BEGINS =
  /\b(?:from|since|start\w*|beg[aiu]n\w*|commenc\w*|effective|opens?|opened|hired|moved?\s+in|happened|occurred|issued|received|served|filed|submitted|delivered|made|arrived|signed|on|between|(?<!\bas\s)of)\s*(?:on|as\s+of|from|is|was)?\s*$/i;
const ENDS =
  /\b(?:to|until|till|through|and|by|end(?:s|ed|ing)?|expir\w+|terminat\w+|conclud\w+|finish\w*|clos\w+|over|back|return\w*|due(?:\s+date)?|deadline|(?:last|final|closing)\s+day|no\s+later\s+than)\s*(?:on|at|is|was|(?:will|shall)\s+be|by|:)?\s*$/i;
const RESULTS = /\b(?:so|thus|hence|therefore|i\.e\.|that\s+is|(?:which|that)\s+means|meaning)\b[^.;!?]*$/i;
// "30 days from the date of this letter" is counted from a day of its own
const ANCHORED = /^\s*(?:from|after|of|following|since|before|prior\s+to|ahead\s+of)\b/i;
// "three business days before the closing. The closing is on Monday, May 5"
const NAMED =
  /^\s*(?:from|after|following|before|prior\s+to|ahead\s+of)\s+(?:the|our|your|my|his|her|its|their)\s+((?:[\p{L}-]+\s+){0,2}[\p{L}-]+)/iu;
const tells = (name) =>
  new RegExp(
    `\\b${name}\\s+(?:date\\s+)?(?:is|was|will\\s+be|takes?\\s+place|falls|happen(?:s|ed)|occur(?:s|red))\\s*(?:(?:set|scheduled|planned)\\s+)?(?:on|for)?\\s*$`,
    'iu'
  );
const OF_TIME =
  /^\s*(?:[^\w\s]|$)|^\s+(?:[\w-]+\s+){0,2}?(?:term|period|duration|lease|contract|agreement|warranty|guarantee|internship|probation|trial|notice|subscription|policy|licen[cs]e|loan|extension|deadline|window|timeline|limit|course|project|plan|stay|visit|membership|program(?:me)?|option|mandate|assignment|engagement|employment|sprint|vacation|trip)s?\b/i;
const FREE = /\b(?:renew\w*|exten[ds]\w*|options?|additional|another|either|or|unless|if|about|approximately)\b/i;
// "a term of 24 months but was terminated on", "24 months from today and the insurance until"
const ELSE =
  /\b(?:but|however|although|though|while|whereas|yet|now|early|remain\w*|was\s+(?:terminated|cancell?ed|amended|waived|suspended))\b|\band\s+(?:the|an?|his|her|its|their|our|your|my)\s+(?!(?:[\w-]+\s+){0,2}?(?:end|last|final|first|term|lease|contract|agreement|period|expir\w+|deadline|due|date|day)\b)/i;
/**
 * Whether so many weeks or months lie in part between two days: twelve monthly payments from 1 January to
 * 1 December, two weeks of work from a Monday to the Friday of the next week.
 */
function touched(text, p, from, to) {
  const [a, b] = [fromDay(from), fromDay(to)];
  if (p.unit === 'week') return a.w === 1 && [5, 6].includes(b.w) && Math.ceil((to - from) / 7) === p.n;
  const ends = [from, to].every((v) => fromDay(v + 1).d === 1);
  return (
    p.unit === 'month' &&
    (a.d === b.d || ends) &&
    (b.y - a.y) * 12 + b.m - a.m + 1 === p.n &&
    /\b(?:each|every|consecutive|monthly|payments?|instal\w+)\b/i.test(text)
  );
}
// "for ten weeks from 1 September, and the employee shall be given the forms before 1 November"
const ANOTHER =
  /\band\s+(?!(?:it|this|that)\s|(?:the\s+|its\s+)?(?:\w+['\u2019]s\s+)?(?:final|last|closing|end|expir\w+|terminat\w+|deadline)\b)(?:[^\s,;]+\s+){1,6}?(?:shall|will|must|may)\s+(?!(?:(?:then|thereafter|automatically|therefore)\s+)?(?:ends?|expire|terminate|finish|run|last|continue|conclude|lapse|cease|be\s+(?:over|finished|complete\w*))\b)/i;
const SENTENCE = /[.;!?]["\u201d')]?\s+(?=\p{Lu})/gu;
/** The sentence that a place lies in, as [from, to]. */
function sentenceAt(text, at) {
  let from = 0;
  for (const m of text.matchAll(SENTENCE)) {
    if (m.index >= at) return [from, m.index];
    from = m.index + m[0].length;
  }
  return [from, text.length];
}
const EMPTY =
  /^(?:days?|weeks?|months?|years?|business|calendar|from|with|that|this|will|shall|must|have|been|they|their|there|then|than|when|which|after|before|until|within|please|also|only|your|january|february|march|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/;
const stems = (s) =>
  new Set((s.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !EMPTY.test(w)).map((w) => w.slice(0, 5)));
const POINTS = /^(?:(?:so|thus|hence|therefore|then|and|but),?\s+)?(?:it|this|that)\b/i;
const FIRST =
  /\b(?:term|period|start(?:ing)?\s+date|effective\s+date|commencement|happened|occurred|took\s+place|(?:we|i|he|she|they|you)\s[^.;!?]{0,60}?(?:start\w*|beg[aiu]n\w*|commenc\w*|hired|moved?\s+in|issued|received|served|filed|submitted|delivered|signed|opened))\b/i;
const LAST =
  /\b(?:term|period|deadline|(?:last|final)\s+day|(?:due|end)\s+date|expir\w+|(?:we|i|he|she|they|you)\s[^.;!?]{0,40}?(?:finish|end|leave|left|stop|complete)\w*)\b/i;
/**
 * Whether one of the two days belongs to something else. The sentences have to speak of one thing: "Please let us know
 * by 30 June" is no end of a lease, and in "The trial is in May. It ends on 15 May" the trial ends.
 */
function strange(text, p, a, b) {
  const [of, first, last] = [p, a, b].map((x) => sentenceAt(text, x.start));
  const odd = (own, others, known) => {
    if (others.some((o) => o[0] === own[0])) return false;
    const s = text.slice(...own);
    if (own[0] && POINTS.test(s)) return ![of, first, last].some((o) => o[0] === sentenceAt(text, own[0] - 2)[0]);
    if (known.test(s)) return false;
    const words = stems(s);
    return !others.some((o) => [...stems(text.slice(...o))].some((w) => words.has(w)));
  };
  return odd(first, [of], FIRST) || odd(last, [of, first], LAST);
}
const ADDED =
  /\b(?:renew\w*|exten[ds]\w*|prolong\w*|postpon\w*|suspen\w*|(?:more|extra|further|additional|longer)\s+(?:\w+\s+)?(?:days?|weeks?|months?|years?))\b/i;
/** Whether the rest of the paragraph gives a reason: "In May the parties added one more year", another first day. */
function excused(beside, p, a, b) {
  if (ADDED.test(beside)) return true;
  const fits = (n, from) => weigh('', [], { ...p, n }, from, b, 'is', false, true)?.ok;
  const more = [...beside.matchAll(new RegExp(COUNT, 'giu'))]
    .map((m) => measure(beside, { g: { ...m.groups, dir: '' }, start: m.index, end: m.index + m[0].length }))
    .filter((q) => q && q.unit === p.unit);
  return (
    more.some((q) => fits(p.n + q.n, a) || (p.n > q.n && fits(p.n - q.n, a))) ||
    namedDays(beside).some((d) => d.kind === a.kind && fits(p.n, d))
  );
}

/**
 * A period and its two days, wherever a text of a few sentences puts them: "The term is five years. It starts on 1
 * January 2025 and ends on 31 December 2030." Nothing when the text names more than two days or more than one period.
 */
export function daysApart(text, beside = '') {
  if (text.length > 260 || FREE.test(text)) return [];
  const days = namedDays(text);
  const periods = [...text.matchAll(new RegExp(COUNT, 'giu'))];
  if (days.length !== 2 || periods.length !== 1 || days[0].kind !== days[1].kind) return [];
  const [m] = periods;
  const [a, b] = days;
  const end = m.index + m[0].length;
  const rest = text.slice(end);
  // "the 90-day area", but "a 30-day period"
  if (/[\s-](?:day|week|month|year)$/i.test(m[0]) && !/^(?:1|one|an?)\b/i.test(m[0]) && !OF_TIME.test(rest)) return [];
  // "the 12 months ending 30 September" look back
  if (/^\s*(?:end(?:ing|ed)|preceding|immediately)\b/i.test(rest)) return [];
  const lead = (d) => text.slice(Math.max(0, d.start - 90), d.start).replace(ON_DAY, '');
  const words = NAMED.exec(rest)?.[1].split(/\s+/) ?? [];
  const named = words.some((w, i) => tells(words.slice(0, i + 1).join(' ')).test(lead(a)));
  if (
    !named &&
    ANCHORED.test(rest) &&
    !(a.start >= end && a.start - end < 70 && !/[.;!?]/.test(text.slice(end, a.start)))
  )
    return [];
  const dir = /^\s*(?:before|prior\s+to|ahead\s+of)\b/i.test(rest) ? 'before' : '';
  const p = measure(text, { g: { ...m.groups, dir }, start: m.index, end });
  if (!p || p.about || (p.relation === 'min' && !dir)) return [];
  if (a.kind === 'weekday') {
    // both ends may count: Monday to Friday are five days
    const spare = (p.n - (b.weekday - a.weekday)) % 7;
    if (p.unit !== 'day' || p.business || dir || spare === 0 || spare === 1) return [];
  }
  const before = text.slice(0, m.index);
  const apart = /[.;!?]\s/.test(text.slice(Math.min(m.index, b.end), Math.max(end, a.start)));
  const term = named || dir || TERM.test(before) || TERM_AFTER.test(rest) || (!apart && FOR.test(before));
  if (!term || !(named || BEGINS.test(lead(a))) || !(ENDS.test(lead(b)) || RESULTS.test(lead(b)))) return [];
  const gap = text.slice(a.end, b.start);
  // "due on January 31 and July 31 of each year"
  if (/^\W*(?:and|or)?\W*$/i.test(gap) && !/\bbetween\W+$/i.test(lead(a))) return [];
  if (ELSE.test(text.slice(Math.max(end, a.end), b.start)) || ANOTHER.test(gap)) return [];
  // "a 60-day investigation, with preliminary findings due by December 20"
  if (/\b(?:preliminary|interim|initial|draft|partial|provisional)\s+(?:[\w-]+\s+){0,4}$/i.test(lead(b))) return [];
  const e = weigh(
    text,
    days,
    p,
    a,
    b,
    (dir || named) && p.relation === 'min' && !RESULTS.test(lead(b))
      ? 'min'
      : named && p.relation === 'max'
        ? 'max'
        : 'is',
    false,
    true
  );
  if (e && !e.ok && pairsOf(p, a, b).some(([x, y]) => touched(text, p, x, y))) return [];
  if (e && !e.ok && (strange(text, p, a, b) || excused(beside, p, a, b))) return [];
  // a contract may begin some time after it is signed
  if (e && !e.ok && /\bsigned\s*(?:on)?\s*$/i.test(lead(a)) && /month|year/i.test(m[0]) && e.off <= 45) return [];
  return e ? [e] : [];
}
