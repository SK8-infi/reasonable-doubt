// Dates that a sentence works out itself: "8 December 2025 (120 days before 10 April 2026)", "unpaid for more than 90 days
// after 10 July 2023, it gave notice on 1 October 2023". The kernel uses this file, so it reads only forms that leave no choice.
import { quantities, showDate } from './quantity.js';
import { WORDS, wordsToNumber } from './words.js';
import { reach } from './calendar.js';

const PERIOD = new RegExp(`(?<![\\d.,$€£₹-])(?<n>\\d{1,4}|${WORDS})(?:\\s*\\(\\s*(?<n2>\\d{1,4})\\s*\\))?[\\s-]+(?:(?<k>business|court|trading|working|banking)\\s+|(?:calendar|consecutive|full|clear|additional)\\s+)?(?<u>day|week|month|year)s?\\b['\\u2019]?(?:\\s+(?:prior\\s+)?(?:written\\s+)?notice)?(?:\\s+(?:immediately|directly))?\\s+(?<dir>from|after|following|of|before|prior\\s+to|preceding|ahead\\s+of)\\b`, 'giu');
const ORDINAL = /^(?:first|second|third|last|half|\p{L}+(?:th|st))$/iu;
const MIN = '(?:more\\s+than|in\\s+excess\\s+of|exceed(?:s|ed|ing)|over|longer\\s+than|greater\\s+than|at\\s+least|(?:not|no)\\s+(?:less|fewer)\\s+than|a\\s+minimum\\s+of|\\u2265|>)', MAX = '(?:within|inside(?:\\s+of)?|less\\s+than|fewer\\s+than|under|up\\s+to|(?:not|no)\\s+more\\s+than|a\\s+maximum\\s+of|at\\s+most|\\u2264|<)';
const LATEST = '(?:not|no)\\s+later\\s+than', EARLIEST = '(?:not|no)\\s+(?:earlier|sooner)\\s+than', ABOUT = '(?:approximately|approx\\.?|about|roughly|nearly|almost|around|some|circa|just|only|~)';
const LIMIT = new RegExp(`(?:\\b|(?<=[^\\p{L}]))(?:(?<min>${MIN})|(?<max>${MAX})|(?<latest>${LATEST})|(?<earliest>${EARLIEST})|(?<about>${ABOUT}))\\s*(?:exactly\\s+|the\\s+|a\\s+(?:period|term)\\s+of\\s+)?$`, 'iu');
const STOP = /[|\n;\u2022\u25cf]|[.!?][*_"'\u201d)\]]*\s+(?=[*_"'\u201c([]*\p{Lu})/u; // the end of a sentence, a cell or an entry
const LEADS = /^[*_)\]"\u201d'\s]*[,(:\u2014\u2013-]*\s*[*_]*(?:(?:being|which\s+(?:is|was)|that\s+is|i\.e\.,?|or|exactly|calculated\s+as|counting)\s+)?$/i;
const GIVES = /^[*_)\]"\u201d'\s]*(?:[,(:=\u2014\u2013\u2192-]+\s*)*(?:(?:which|that|is|are|was|being|i\.e\.,?|or|and|therefore|thus|expir\w+|end(?:s|ed|ing)?|fall(?:s|ing)?|fell|lands?|runs?|until|through|by|on|(?:no|not)\s+later\s+than|to|deadline|due|yields?|gives?|equals?|would|will|be|the|date|of|=|\u2192)[\s,:*_=\u2192]*)*[*_]*$/i;
const HOLDS = /\b(?:assum\w+|based\s+(?:up)?on|if|(?<!\b(?:is|was|be|been|were|are)\s)given|using|measured\s+from|counted\s+from|calculated\s+from)\b/i;
const DAYS = { day: 1, week: 7, month: 30.44, year: 365.25 };

/** Every date a sentence works out, as { start, end, from, to, n, unit, relation, certain, ok, shown }. */
export function deadlines(text) {
  if (!/\b(?:day|week|month|year)s?\b/i.test(text) || !/(?:19|20)\d\d/.test(text)) return [];
  const dates = quantities(text).filter((q) => q.kind === 'date'), out = [];
  if (dates.length < 2) return out;
  const periods = [...text.matchAll(PERIOD)].map((m) => ({ m, g: m.groups, start: m.index, end: m.index + m[0].length })), between = (a, b) => text.slice(a, b);
  for (const { g, start, end } of periods) {
    const n = g.n2 ? +g.n2 : /^\d/.test(g.n) ? +g.n : wordsToNumber(g.n), unit = g.u.toLowerCase(), business = !!g.k, minus = /before|prior|preced|ahead/i.test(g.dir);
    if (!n || n % 1 || ORDINAL.test(g.n) || n * DAYS[unit] > 12000 || (g.n2 && !/^\d/.test(g.n) && wordsToNumber(g.n) !== n)) continue;
    const lead = between(Math.max(0, start - 45), start), lim = LIMIT.exec(lead)?.groups ?? {}, head = lead.slice(0, LIMIT.exec(lead)?.index ?? lead.length), at = start - lead.length + head.length;
    if (/(?:\d|\b(?:to|or|and|plus|each|every|another|additional|further|first|last|next|initial))\s*[\u2013-]?\s*$/i.test(head) || /[\u2013-]$/.test(lead)) continue; // "30 to 60 days", "an additional 30 days"
    const relation = lim.min ? 'min' : lim.max ? 'max' : lim.latest ? (minus ? 'min' : 'max') : lim.earliest ? (minus ? 'max' : 'min') : 'is';
    const next = dates.filter((d) => d.start >= end), prev = dates.filter((d) => d.end <= at), near = (d, from, most) => d && d.start - from <= most && !STOP.test(between(from, d.start)) && !periods.some((p) => p.start >= from && p.start < d.start), [a, b] = next, before = prev.at(-1);
    const plain = (s) => !/[(:]|\s[\u2013\u2014-]\s|\b(?:in\s+place\s+of|instead\s+of|rather\s+than|versus|vs)\b/i.test(s) && !/\b(?:earlier|later|sooner|greater)\s+(?:of|to)\b|\bor\b/i.test(s) && !/\b(?:anniversary|end|expiration|month|quarter)\s+(?:of|in\s+which)\b/i.test(s);
    const add = (from, to, rel, certain) => {
      if (from.lo !== from.hi || to.lo !== to.hi || from.value === to.value) return;
      const r = reach(from.value, minus ? -n : n, unit, business), days = Math.abs(to.value - from.value), behind = minus ? to.value > from.value : to.value < from.value, whole = n * DAYS[unit] * (business ? 1.4 : 1), slack = lim.about ? Math.max(3, 0.1 * whole) : 0;
      if (behind) return;
      const loose = unit !== 'day' && !business && !/\b(?:deadline|due|expir\w*|no\s+later\s+than|until|through|must|end(?:s|ing)?|by)\b/i.test(text.slice(Math.max(0, to.start - 35), to.end + 20)) && days > (n - 0.5) * DAYS[unit] && days < (n + 0.5) * DAYS[unit]; // "six weeks before" tells a story and sets no deadline
      const sameMonth = (unit === 'month' || unit === 'year') && showDate(r.want).slice(-8) === showDate(to.value).slice(-8); // a term that runs to the end of a month
      const early = to.value < r.lo - slack, late = to.value > r.hi + slack, short = minus ? late : early, long = minus ? early : late;
      const ok = rel === 'is' ? !(early || late) || sameMonth || loose : rel === 'min' ? !short : !long;
      // "on 20 November (42 days after discovery of the 5 October designation on 9 October)": another date of the sentence is the one that was counted from.
      if (!ok && rel === 'is' && dates.some((d) => { if (d === from || d === to || d.lo !== d.hi || Math.abs(d.start - start) > 220 || STOP.test(between(Math.min(d.end, start), Math.max(d.start, end)))) return false; const w = reach(d.value, minus ? -n : n, unit, business); return to.value >= w.lo && to.value <= w.hi && d.value !== to.value; })) return;
      if (!ok && rel === 'min' && days < 0.5 * whole) return; // so far apart that the two do not belong together
      if (!ok && rel === 'max' && days > 1.6 * whole) return;
      if (!ok && rel === 'is' && (days > 2.2 * whole || days < 0.45 * whole)) return;
      const span = `${n} ${business ? 'business ' : ''}${unit}${n === 1 ? '' : 's'}`, side = minus ? 'before' : 'after';
      // "10 business days before 17 July" is one day earlier when the 4th of July is not a business day. That matters only when the stated date is the later one.
      const holiday = ok && business && minus && to.value > r.want && to.value <= r.plain;
      out.push({ start: Math.min(at, from.start, to.start), end: Math.max(end, from.end, to.end), from, to, period: [start, end], relation: rel, certain: certain && !lim.about, ok, holiday, off: Math.abs(to.value - r.want), title: holiday ? `${showDate(to.value)} is ${span} ${side} ${showDate(from.value)} only if a public holiday counts as a business day` : rel === 'is' ? `${span} ${side} ${showDate(from.value)} is ${showDate(r.want)}, not ${showDate(to.value)}` : `${showDate(to.value)} is ${rel === 'min' ? 'less' : 'more'} than ${span} ${side} ${showDate(from.value)}`,
        shown: `${showDate(from.value)} ${minus ? 'minus' : 'plus'} ${span} is ${showDate(r.want)}; ${showDate(to.value)} is ${days} days ${side} ${showDate(from.value)}` });
    };
    // "8 December 2025 (120 days before 10 April 2026)"
    // In "seven days before the meeting, asking for replies by 10 June" the date is not the day of the meeting.
    const names = (s) => plain(s) && !/\b(?:by|until|through)\s*[*_]*$|\b(?:request|ask|call|invit)ing\b/i.test(s);
    if (near(a, end, 70) && names(between(end, a.start)) && !/\)/.test(between(end, a.start)) && before && at - before.end <= 25 && LEADS.test(between(before.end, at))) { add(a, before, relation, relation === 'is'); continue; }
    if (near(a, end, 70) && plain(between(end, a.start)) && b && near(b, a.end, 45) && GIVES.test(between(a.end, b.start)) && !/^\s*(?:and|or|and\/or|to|through|until|[\u2013\u2014-])\s*$/i.test(between(a.end, b.start))) { // "30 days after 3 February 2025 is 5 March 2025"
      const event = /\bon\s*[*_]*$/i.test(between(a.end, b.start)) && !/expir|end|fall|fell|due|deadline|land/i.test(between(a.end, b.start));
      add(a, b, relation === 'max' && !event ? 'is' : relation, relation === 'is');
      continue;
    }
    // "within 30 days of signing (12 July 2025, if signed on 12 June 2025)"
    if (near(a, end, 90) && b && near(b, a.end, 80) && HOLDS.test(between(a.end, b.start)) && plain(between(end, a.start).replace(/[(:]/g, ' ')) && !near(next[2], b.end, 60)) { add(b, a, relation === 'max' ? 'is' : relation, false); continue; }
    // "unpaid for more than 90 days after 10 July 2023, it gave notice on 1 October 2023"
    if (relation === 'is' || !near(a, end, 60) || !plain(between(end, a.start))) continue;
    const met = (d) => { const r = d && reach(a.value, minus ? -n : n, unit, business); return !!r && (relation === 'min') === (minus ? d.value <= r.hi : d.value >= r.lo) && (minus ? d.value < a.value : d.value > a.value); }; // another date of the sentence keeps the limit
    if (b && near(b, a.end, 140) && /\b(?:on|dated|by)\s*[*_]*$/i.test(between(a.end, b.start)) && !(before && !STOP.test(between(before.end, at)) && met(before))) add(a, b, relation, false);
    else if (before && at - before.end <= 140 && !STOP.test(between(before.end, at)) && /\b(?:on|dated|by)\s*[*_]*$/i.test(between(Math.max(0, before.start - 12), before.start)) && !periods.some((p) => p.start > before.end && p.start < start)) add(a, before, relation, false);
  }
  return out;
}
