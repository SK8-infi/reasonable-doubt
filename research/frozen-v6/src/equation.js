// Arithmetic that a text writes out itself: "$1,360,000 + $940,000 = $2,300,000", "$2,300,000 ($1,360,000 + $940,000)",
// "24 months x $5,000, for a total of $120,000". The kernel uses this file. It reports a working as wrong only when it
// could read all of it and no harmless reading explains the difference.
import { quantities, show, upTo, asides } from './quantity.js';
import { SIGN as MONEY, currencyOf, flat } from './currency.js';

const EQUALS =
  '=|\\u2248|(?:,\\s*)?\\b(?:which\\s+)?(?:equals|totals|totall?ing|is\\s+equal\\s+to)\\b|(?:,\\s*)?\\bfor\\s+an?\\s+(?:grand\\s+)?(?:total|aggregate)\\s+of\\b';
const SIGN = {
  plus: '+',
  times: '*',
  'multiplied by': '*',
  'divided by': '/',
  minus: '-',
  less: '-',
  x: '*',
  '\u00d7': '*',
  '\u00f7': '/',
  '\u2212': '-',
  '\u2013': '-',
  '\\times': '*',
  '\\cdot': '*',
  '\\div': '/'
};
// words may stand between a figure and a sign, but no other sign
const FREE =
  '[^\\d:;|\\[\\]=+*\\u00d7\\u00f7\\u2248\\u221a^\\u00b2\\u00b3\\u00b9\\u2070-\\u2079\\u00bc-\\u00be\\u2150-\\u215e]';
const BETWEEN = new RegExp(
  `^(?<a>${FREE}{0,60}?)(?:(?<eq>${EQUALS})|(?<op>[+*\\u00d7\\u00f7]|\\\\(?:times|cdot|div)\\b|(?<!\\\\)\\b(?:plus|times|multiplied\\s+by|divided\\s+by|minus|less(?!\\s+than))\\b|(?<=\\s)[xX/\\u2212\\u2013-](?=\\s|$)|^[xX](?=\\s*\\()))(?<b>${FREE}{0,60})$`,
  'u'
);
const ANY_SIGN = /[+*\u00d7\u00f7\u221a^]|\s[x/\u2212\u2013-]\s|\b(?:plus|times|minus|multiplied|divided)\b/i;
const LABEL =
  /\b(?:years?|fy|ty|cy|tranches?|phases?|rounds?|rd\.?|sections?|milestones?|through|items?|documents?|exhibits?|no\.?|numbers?|levels?|types?|class|series|parts?|buildings?|tiers?|weeks?|pages?|counts?|lots?|units?|q[1-4]|top|line|note|step|and|,)\s*$/i;
// A rate by the day and a time in weeks: factors that a working may leave out, and the words that must stand near it.
const DAY = /\b(?:days?|daily|diem|nights?)\b/i;
const WEEK = /week/i;
const MONTH = /month|\/\s?mo\b/i;
const QUARTER = /quarter/i;
const HOUR = /\b(?:hours?|hourly|hrs?)\b/i;
const CLOCK = [
  [7, DAY, WEEK],
  [12, MONTH],
  [4, QUARTER],
  [4, WEEK, MONTH],
  [3, QUARTER, MONTH],
  [2, /\b(?:semi|half|bi)/i],
  [52, WEEK],
  [26, /bi-?week|fortnight/i],
  [365, DAY],
  [360, DAY],
  [30, DAY, MONTH],
  [24, HOUR, DAY],
  [40, HOUR, WEEK],
  [2080, HOUR]
];
const SCALES = [100, 1e3, 1e6, 1e9];
/**
 * The currency an amount names: "CAD $98,400" and "C$98,400" are Canadian dollars, a plain "$98,400" counts as US
 * dollars.
 */
const CODES = '(?:USD|EUR|GBP|INR|CHF|CAD|AUD|NZD|HKD|SGD|JPY|CNY|RMB|MXN|BRL|ZAR)';
const currency = (q) => q.kind === 'money' ? q.code ?? currencyOf(q.raw) ?? q.raw.replace(/[\d\s].*$/s, '') : null;
const isYear = (q) => q.kind === 'number' && q.value >= 1900 && q.value <= 2100 && !/[.,]/.test(q.raw);

const FACTOR = new RegExp(`^\\s*\\(?\\s*${MONEY}?\\d`, 'i');
/** Figures as arithmetic uses them. A minus before a figure is read as a sign, and "5,500 x" is a number and a sign. */
function figures(text) {
  const aside = asides(text);
  return quantities(text, { table: true }).filter((q) => q.kind !== 'date' && !aside(q.start)).map((q) => {
    const code =
      q.kind === 'money' &&
      (
        new RegExp(`\\b(${CODES})\\s*$`).exec(text.slice(Math.max(0, q.start - 5), q.start)) ??
        new RegExp(`^\\s?(${CODES})\\b`).exec(text.slice(q.end, q.end + 5))
      )?.[1];
    const out = { ...(q.value < 0 ? { ...q, value: -q.value, lo: -q.hi, hi: -q.lo } : q), ...(code && { code }) };
    const sign = /\s?[x\u00d7]$/i.exec(q.raw);
    if (
      sign &&
      (
        FACTOR.test(text.slice(q.end, q.end + 20)) ||
        (/\u00d7$/.test(q.raw) && /^\s*\(?\s*\p{L}/u.test(text.slice(q.end)))
      )
    )
      Object.assign(out, {
        raw: q.raw.slice(0, -sign[0].length),
        end: q.end - sign[0].length,
        kind: currencyOf(q.raw) ? 'money' : 'number'
      });
    // A whole number of things is exact. A price or a rate may have been rounded.
    // "52.0M" is rounded
    return out.kind === 'number' && Number.isInteger(out.value) && !out.rough && /^[\d,]+$/.test(out.raw.trim())
      ? { ...out, lo: out.value, hi: out.value }
      : out;
  });
}

const ends = (a, b, f) => {
  const p = [f(a.lo, b.lo), f(a.lo, b.hi), f(a.hi, b.lo), f(a.hi, b.hi)];
  return { lo: Math.min(...p), hi: Math.max(...p) };
};
const CALC = {
  '+': (a, b) => ({ lo: a.lo + b.lo, hi: a.hi + b.hi }),
  '-': (a, b) => ({ lo: a.lo - b.hi, hi: a.hi - b.lo }),
  '*': (a, b) => ends(a, b, (x, y) => x * y),
  '/': (a, b) => (b.lo <= 0 && b.hi >= 0 ? null : ends(a, b, (x, y) => x / y))
};
/** What a working yields: money, a plain number, a share, or null when the figures do not go together. */
const KIND = {
  '+': (a, b) => (a === b ? a : [a, b].every((k) => k === 'money' || k === 'number') ? 'money' : null),
  '*': (a, b) =>
    a === 'money' && b === 'money'
      ? null
      : a === 'money' || b === 'money'
        ? 'money'
        : a === 'percent' && b === 'percent'
          ? 'percent'
          : 'number',
  '/': (a, b) => (a === b ? 'share' : a === 'money' ? 'money' : b === 'money' ? null : 'number')
};
/** Works out a list of figures, signs and brackets. With `flat`, strictly from left to right. */
function work(tokens, flat) {
  let i = 0;
  // the 1 of "1 - 10%" is 100%
  const whole = (v, w) => v.kind === 'number' && v.lo === 1 && v.hi === 1 && w.kind === 'percent' ? 'percent' : v.kind;
  const join = (op, a, b) => {
    const v = a && b && CALC[op](a, b);
    const kind = v && ('+-'.includes(op) ? KIND['+'](whole(a, b), whole(b, a)) : KIND[op](a.kind, b.kind));
    return v && kind ? { ...v, kind } : null;
  };
  const atom = () => {
    const t = tokens[i++];
    if (t !== '(') return typeof t === 'object' ? t : null;
    const v = sum();
    return tokens[i++] === ')' ? v : null;
  };
  const product = () => {
    let v = atom();
    while ('*/'.includes(tokens[i] ?? '?') || (flat && '+-'.includes(tokens[i] ?? '?')))
      v = join(tokens[i++], v, atom());
    return v;
  };
  const sum = () => {
    let v = product();
    while ('+-'.includes(tokens[i] ?? '?')) v = join(tokens[i++], v, product());
    return v;
  };
  const v = sum();
  return i === tokens.length ? v : null;
}
const point = (tokens) =>
  work(tokens.map((t) => (typeof t === 'object' ? { lo: t.value, hi: t.value, kind: t.kind } : t)))?.lo;
const overlap = (a, b) => a.lo <= b.hi + 1e-9 * Math.abs(b.hi) && b.lo <= a.hi + 1e-9 * Math.abs(a.hi);
// the minus of a stated figure may stand far from it
const meets = (a, b) => overlap(a, b) || overlap({ lo: -a.hi, hi: -a.lo }, b);
const unitOf = (v) => {
  let u = 1;
  const n = Math.round(Math.abs(v));
  while (n && n % (u * 10) === 0) u *= 10;
  return u;
};

/** "\$80\text{M}" is $80M and "25\%" is 25%. Every place stays where it was. */
export const unwrap = (s) =>
  s.replace(/\\text\{([^{}]*)\}/g, (all, x) => x + ' '.repeat(all.length - x.length)).replace(/\\(?=%)/g, ' ');

// "8.00% per annum (SOFR of 4.80% plus 3.20%) \u00d7 46 days": a remark between a figure and the sign that follows it
const REMARK = /(?<=\d\s?%?(?:\s\p{L}+){0,3}\s?)\((?=[^()]*\p{L}{3})[^()=\u00d7\u00f7*]{4,100}\)(?=\s*[\u00d7\u00f7]\s*[$\u20ac\u00a3\u20b9(\d]|\s\*\s[$\u20ac\u00a3\u20b9\d])/gu;
/** The text without such remarks. Every place stays where it was. */
const unremarked = (s) => s.replace(REMARK, (all) => ' '.repeat(all.length));
// "46 days / 365"
const OF_A_YEAR = /^\s*(?:calendar\s+)?(?:days?|months?)\s*$/i;

/** Every working the text writes out, as { start, end, stated, parts, ok, shown }. */
export function equations(source) {
  const clean = unwrap(source);
  const text = unremarked(flat(clean));
  if (
    !/[=+*\u00d7\u00f7\u2248]|\s[xX/\u2212\u2013-]\s|\b(?:plus|times|minus|less|multiplied|divided|equals|totall?ing|(?:total|aggregate) of)\b/.test(
      text
    )
  )
    return [];
  const q = figures(text).map((x) => ({ ...x, raw: clean.slice(x.start, x.end) }));
  const out = [];
  let linked = -1; // the last figure that a sign joined to the one before it
  for (let i = 0; i < q.length;) {
    const chain = [q[i]];
    const links = [];
    let j = i;
    for (let l; j + 1 < q.length && (l = link(j));) {
      links.push(l);
      chain.push(q[++j]);
    }
    if (links.length) read(i, chain, links);
    if (links.length) linked = j;
    i = j + 1;
  }
  return out;

  function link(i) {
    const t = text.slice(q[i].end, q[i + 1].start).replace(/ {2,}/g, ' ');
    const next = q[i + 1];
    if (/^\s*of\s+(?:the\s+)?$/i.test(t) && q[i].kind === 'percent')
      return (next.kind === 'money' || next.value >= 1000) && !isYear(next)
        ? { op: '*', close: 0, open: 0, words: '' }
        : null;
    const m = BETWEEN.exec(t);
    if (!m) return null;
    const plain = (s) => s.replace(/\([^()]*\)/g, '');
    const a = plain(m.groups.a);
    const b = plain(m.groups.b).replace(m.groups.eq ? /[-\u2212\u2013]\s?$/ : /$^/, '');
    // "+ $3,140,000 - stock compensation = $5,200,000"
    if (m.groups.eq && /\s[\u2212\u2013-]\s*\p{L}|\b(?:plus|minus|less(?!\s+than)|times|net\s+of)\b/iu.test(a))
      return null;
    // "Meeting 4 ($3,200 fee + $1,520 travel), totaling $12,800"
    if (/\\frac/.test(t) || (m.groups.eq && /[a-z]/i.test(m.groups.eq) && /\)/.test(a))) return null;
    // "less two $1,875,000 payments"
    if (
      /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|both|each|every|several|half|twice|double)\s*$/i.test(
        b
      )
    )
      return null;
    if (
      /[.!?]\s+[A-Z(]|[,)]\s*(?:and|but|while|so|the|an?|with)\b/.test(a) ||
      /[.!?]\s+[A-Z(]|[-\u2212\u2013]\s?$/.test(b) ||
      /\(/.test(a) ||
      /\)/.test(b)
    )
      return null;
    const said = m.groups.op?.toLowerCase().replace(/\s+/g, ' ');
    const op = m.groups.eq ? '=' : SIGN[said] ?? said;
    const words = /\p{L}/u.test((a + b).replace(/\\[a-z]+/g, ''));
    // "5 PM - Sun 5 PM", "520 hourly / 370 salaried"
    const share = said === '/' && OF_A_YEAR.test(a) && !/\p{L}/u.test(b) && [12, 30, 360, 365, 366].includes(next.value);
    if (((op === '-' && !/^[a-z]/.test(said)) || said === '/') && words && !share) return null;
    return {
      op,
      said,
      blank: !/[\p{L},]/u.test(a),
      soft: /\u2248|approx|approach|about|roughly|nearly|almost|~/i.test(t),
      spoken: /^[a-z]{4}/i.test(said ?? '') || /[a-z]/i.test(m.groups.eq ?? ''),
      close: a.split(')').length - 1,
      open: b.split('(').length - 1,
      words: t
    };
  }

  function read(i, chain, links) {
    const first = chain[0];
    const last = chain.at(-1);
    const before = text.slice(Math.max(0, first.start - 45), first.start);
    const after = text.slice(last.end, last.end + 40);
    const prev = q[i - 1];
    const next = q[i + chain.length];
    const lead = /\(\s*$/.test(before) ? 1 : 0;
    const cut = before.replace(/\(\s*$/, '');
    // Part of the working could not be read when a sign stands just outside the figures that were read.
    if (
      /(?:[+*\u00d7\u00f7/\u2212^]|\s[x\u2013-]|\d\s?[x\u2013-]|\b(?:plus|times|minus|less|by|per|half|thirds?|quarters?))\s*$/i.test(
        cut
      ) ||
      (
        /\bof\s*$/i.test(cut) &&
        !/\b(?:sum|total|amount|aggregate|cost|price|value|rent|fee|payment|balance|result|combination)s?\s+of\s*$/i.test(
          cut
        )
      )
    )
      return;
    const gapBefore = prev ? text.slice(prev.end, first.start) : '.';
    if (gapBefore.length < 90 && (ANY_SIGN.test(gapBefore) || /\}\s*\{/.test(gapBefore))) return;
    if (/\b(?:between|from)\b(?:[^.;|]|\.\d){0,30}\b(?:and|to)\s*$/i.test(cut)) return; // "between 1.4 and 2.1 times"
    // "$15,000,000 ($562,500 for the fund) plus $10,000,000"
    if (
      chain.some(
        (f) =>
          f.kind === 'money' &&
          /\(\s*$/.test(upTo(text, f.start)) &&
          /^\s*(?!(?:per|an?|each|\/|months?|years?|shares?)\b)[^()\d]*\p{L}{4}[^()\d]*\)/u.test(
            text.slice(f.end, f.end + 60)
          )
      )
    )
      return;
    // "2x base salary ($485,000) plus bonus ($242,500), totaling $1,212,500"
    if (lead && /\d\s?[x\u00d7]\s+[\p{L}\s'-]{2,40}$/u.test(cut)) return;
    if (links.filter((x) => x.said === '/').length > 1) return; // "40% / 35% / 25%" is a list
    // "60.1% - 65.0% loss ratio = 17%" is a range and its rate
    if (
      chain.length === 3 &&
      links[0].op === '-' &&
      links[1].op === '=' &&
      (!links[1].blank || first.kind === 'percent') &&
      first.kind === chain[1].kind &&
      first.value < chain[1].value
    )
      return;
    // "the sum of $280 and $95, divided by $473"
    if (
      /\b(?:sum|total|product|difference|aggregate|combination|average)\s+of\b[^.;|]{0,90}\b(?:and|plus)\s*\(?$/i.test(
        text.slice(Math.max(0, first.start - 140), first.start)
      )
    )
      return;
    // "value $480M; less exit debt ($85M + $175M) = $220M"
    if (lead && /\b(?:less|minus|plus|net\s+of|after|before|deduct\w*|subtract\w*|add\w*)\b[^.;|=()]{0,40}$/i.test(cut))
      return;
    // a line number of a transcript, or "25% contingency ($2,175,000) + ..."
    if (/^\s*$/.test(gapBefore) || (linked === i - 1 && gapBefore.length < 60 && !/[.;:|=]/.test(gapBefore))) return;
    if (
      /^\s*(?:[+*\u00d7\u00f7/^\u00b2\u00b3\u00b9\u2070-\u2079\u00bc-\u00be\u2150-\u215e]|[x\u2212\u2013-]\s*[$\d]|\)?\s*(?:plus|less|minus|times|multiplied|divided)\b)/i.test(
        after
      )
    )
      return;
    if (
      next &&
      next.start - last.end < 90 &&
      ANY_SIGN.test(text.slice(last.end, next.start)) &&
      !/[.;:|]/.test(text.slice(last.end, next.start))
    )
      return;
    const sides = [[]];
    const figs = [[]];
    const joins = [];
    for (const [n, f] of chain.entries()) {
      if (n && links[n - 1].op === '=') {
        sides.push([]);
        figs.push([]);
        joins.push(links[n - 1]);
      } else if (n) sides.at(-1).push(links[n - 1].op);
      sides.at(-1).push(...Array(n ? links[n - 1].open : lead).fill('('), f, ...Array(links[n]?.close ?? 0).fill(')'));
      figs.at(-1).push(f);
    }
    // Brackets around the whole sentence are not part of the working.
    const tidy = (s) => {
      const d = s.filter((x) => x === '(').length - s.filter((x) => x === ')').length;
      return d === 0 ? s : d > 0 && s[0] === '(' ? s.slice(d) : d < 0 && s.at(-1) === ')' ? s.slice(0, d) : null;
    };
    const words = links.map((x) => x.words).join(' ') + text.slice(last.end, last.end + 25);
    const soft = links.some((x) => x.soft);
    for (const [k, eq] of joins.entries()) {
      const l = tidy(sides[k]);
      const r = tidy(sides[k + 1]);
      if (!l || !r) continue;
      if (figs[k].length > 1 && figs[k + 1].length === 1)
        judge(figs[k + 1][0], l, figs[k], { words, soft, told: eq.spoken });
      // In "15% cap = $30,750 x 12" the first figure is part of a name. It is a result only when nothing stands between
      // it and the sign.
      else if (
        figs[k].length === 1 &&
        figs[k + 1].length > 1 &&
        eq.blank &&
        !eq.spoken &&
        !LABEL.test(text.slice(Math.max(0, figs[k][0].start - 20), figs[k][0].start))
      )
        judge(figs[k][0], r, figs[k + 1], { words, soft, slash: links.some((x) => x.said === '/') });
    }
    if (joins.length || !prev) return;
    // "$2,300,000 ($1,360,000 + $940,000)": the bracket shows how the figure before it was worked out.
    const gap = text.slice(prev.end, first.start);
    const inside = tidy(sides[0].slice(lead));
    const signs = links.map((x) => x.said);
    if (
      !inside ||
      !lead ||
      !/^(?:\s+(?:per|a|each)\s+\p{L}+|\s+(?:shares|units|sq\.?\s?ft\.?|square\s+feet|rsf|days|months|hours|total))?\s*\((?:i\.e\.,?\s*|=\s*|being\s+|calculated\s+as\s+)?$/iu.test(
        gap
      ) ||
      !/^[^\d()]{0,40}\)/.test(after)
    )
      return;
    if (
      LABEL.test(text.slice(Math.max(0, prev.start - 20), prev.start)) ||
      (signs.includes('/') && !['percent', 'multiple'].includes(prev.kind)) ||
      (signs.some((s) => '-\u2013\u2212'.includes(s ?? '?')) && chain.some((f) => f.kind === 'number'))
    )
      return;
    judge(prev, inside, chain, { words, soft, slash: signs.includes('/'), spoken: links.some((x) => x.spoken) });
  }

  function judge(stated, tokens, parts, { words, soft, slash, spoken, told }) {
    const minus = tokens.map(
      (t, n) =>
        typeof t === 'object' && tokens[n - 1] === '(' && tokens[n + 1] === ')'
          ? { ...t, value: -t.value, lo: -t.hi, hi: -t.lo }
          : t
    );
    const signed = minus.some((t, n) => t !== tokens[n]) && work(minus);
    // "twelve (12) months"
    for (let n = 0; n + 2 < tokens.length; n++)
      if (tokens[n] === '(' && typeof tokens[n + 1] === 'object' && tokens[n + 2] === ')')
        tokens.splice(n, 3, tokens[n + 1]);
    const value = work(tokens);
    const ops = tokens.filter((t) => typeof t === 'string' && !'()'.includes(t));
    // "in 2024 less $410,000", "model years 1994+"
    if (parts.some(isYear) && !isYear(stated) && parts.some((p) => !isYear(p)) && ops.some((o) => '+-'.includes(o)))
      return;
    if (new Set([stated, ...parts].map(currency).filter(Boolean)).size > 1) return; // "$584,000 + CAD $98,400"
    // "$1,280,000,000 ($1.28B x 0.6)" are two cells of a table
    if (
      ops.some((o) => '*/'.includes(o)) &&
      parts.some((p) => p.kind === stated.kind && p.value > 1 && overlap(p, stated)) &&
      Math.abs(point(tokens) / stated.value - 1) > 0.01
    )
      return;
    if (
      !value ||
      !ops.length ||
      parts.length > 24 ||
      (isYear(stated) && parts.some(isYear)) ||
      parts.some((p) => p.kind === 'multiple' && ops.some((o) => '+-'.includes(o)))
    )
      return;
    // a line number of a transcript, not an amount
    const mixed =
      ops.some((o) => '+-'.includes(o)) &&
      parts.some((p) => p.kind === 'money') &&
      parts.some((p) => p.kind === 'number' && p.value < 1000 && Number.isInteger(p.value)) &&
      !ops.some((o) => '*/'.includes(o));
    const fits = {
      money: ['money', 'number'],
      number: ['number', 'money', 'percent'],
      percent: ['percent', 'number'],
      share: ['percent', 'number', 'multiple'],
      multiple: ['multiple', 'number']
    }[value.kind];
    if (
      mixed ||
      !fits.includes(stated.kind) ||
      (value.kind === 'money' && stated.kind === 'number' && stated.value < 1000) ||
      (
        value.kind === 'number' &&
        stated.kind !== 'number' &&
        parts.some((p) => p.value >= 1000 && Number.isInteger(p.value))
      )
    )
      return;
    const only = (o) => ops.every((x) => o.includes(x));
    const after = (x) => text.slice(x.end, x.end + 30).toLowerCase();
    const unit = parts.map((x) => /^\s?([a-z]+)/.exec(after(x))?.[1]);
    // "$1,260,000 plus $285,000 a year totaling $855,000"
    if (only('+') && (spoken || told) && /^\s*(?:\/|per\b|an?\b|each\b|annual|month|week)/.test(after(parts.at(-1))))
      return;
    // "two suites of 7,100 NRS each plus 2,844 NRS, totaling 17,044 NRS"
    if (only('+') && parts.some((x) => /^\s?(?:[\p{L}.]+\s+){0,2}?(?:each|apiece)\b/u.test(after(x)))) return;
    // "624 GB plus 4 refreshes totaling 1,920 GB"
    if (
      only('+') &&
      value.kind === 'number' &&
      unit.length === 2 &&
      unit[0] &&
      unit[1] &&
      unit[0] !== unit[1] &&
      unit.includes(/^\s?([a-z]+)/.exec(after(stated))?.[1])
    )
      return;
    // "32.50% + 15.00% = 86.36% of the other owners" is a share of something else
    if (
      only('+-') &&
      value.kind === 'percent' &&
      /^\s*of\s/.test(after(stated)) &&
      !parts.some((p) => /^\s*of\s/.test(after(p)))
    )
      return;
    // "(A at $300M, B at $250M, C at $200M, plus D at $175M = $925M)": the list before the sign belongs to the sum.
    if (only('+'))
      for (
        let n = q.indexOf(parts[0]) - 1, run = work(tokens);
        run && n >= 0 && parts[0].start - q[n].end < 400 && !/[.;|=]\s|\)/.test(text.slice(q[n].end, q[n + 1].start));
        n--
      ) {
        if (q[n].kind !== parts[0].kind) continue;
        run = { ...run, lo: run.lo + q[n].lo, hi: run.hi + q[n].hi };
        if (meets(run, stated)) return;
      }
    // "5.1 Ac + 3.5 Ac = 2.8 MG"
    if (
      only('+-') &&
      value.kind === 'number' &&
      unit[0] &&
      unit.every((x) => x === unit[0]) &&
      /^\s?[a-z]/.test(after(stated)) &&
      !new RegExp(`\\b${unit[0]}\\b`).test(after(stated))
    )
      return;
    // a quotient rounded to a whole number
    if (
      stated.kind === 'number' &&
      stated.lo === stated.hi &&
      !(only('+-') && parts.every((p) => Number.isInteger(p.value)))
    )
      stated = { ...stated, lo: stated.value - 0.5, hi: stated.value + 0.5 };
    // the last printed digit may have been cut off instead of rounded
    const mid = point(tokens);
    const gap = Math.abs(mid - stated.value);
    const size = Math.abs(stated.value);
    const u = unitOf(stated.value);
    const last = stated.hi - stated.lo;
    const flat = tokens.includes('(') ? null : work(tokens, true);
    const times = (k) => meets({ lo: value.lo * k, hi: value.hi * k }, stated);
    const start = Math.min(stated.start, ...parts.map((p) => p.start));
    const end = Math.max(stated.end, ...parts.map((p) => p.end));
    const same = (x) => Math.abs(x.value - mid) <= Math.max((x.hi - x.lo) / 2, 1e-9 * Math.abs(mid));
    const ok =
      meets(value, { lo: stated.lo - last / 2, hi: stated.hi + last / 2 }) ||
      gap <= 2e-5 * size ||
      (signed && meets(signed, stated)) ||
      (gap <= 5e-4 * size && ops.some((o) => '*/'.includes(o))) ||
      (soft && gap <= 0.02 * size) ||
      (flat && meets(flat, stated)) ||
      (gap <= 0.0035 * size && gap <= u / 2 && u >= 100) ||
      SCALES.some((k) => times(k) || times(1 / k)) ||
      (
        ops.some((o) => '*/'.includes(o)) &&
        CLOCK.some(
          ([k, ...said]) =>
            said.every((x) => x.test(words)) &&
            !parts.some((p) => p.value === k) &&
            (times(k) || times(1 / k))
        )
      ) || // figures in thousands, or a rate by the day and a time in weeks
      (ops.every((o) => o === '+') && times(1 / parts.length)) || // an average
      (
        ops.length === 1 &&
        ops[0] === '*' &&
        parts.some(
          (p) =>
            p.kind === 'percent' &&
            p.value < 1 &&
            [1, -1].some((s) =>
              meets({ lo: value.lo * (1 + s * p.value) / p.value, hi: value.hi * (1 + s * p.value) / p.value }, stated))
        )
      ) || // "$1.057B (30% x $1.51B)" is a drop of 30%
      (
        value.kind === 'share' &&
        [1, -1].some(
          (s) =>
            meets({ lo: value.lo - s, hi: value.hi - s }, stated) ||
            meets({ lo: s - value.hi, hi: s - value.lo }, stated)
        )
      ); // a mark-up or a drop
    // figures this far apart were not meant as one amount, unless a point slipped
    const ratio = Math.abs(mid) / size;
    const tenfold = Math.abs(ratio - 10) < 0.05 || Math.abs(ratio - 0.1) < 0.0005;
    // the passage gives the right result next to it
    if (
      !ok &&
      (
        ((ratio < 0.25 || ratio > 4) && !tenfold) ||
        ((spoken || slash) && gap > (slash ? 0.1 : 0.2) * size) ||
        q.some((x) => x !== stated && !parts.includes(x) && same(x))
      )
    )
      return;
    const shown = tokens
      .map((t) => (typeof t === 'object' ? t.raw.trim() : t === '*' ? '\u00d7' : t))
      .join(' ')
      .replace(/\( /g, '(')
      .replace(/ \)/g, ')');
    // the figure as it is printed
    const whole = (x) => {
      const m = /^\S*?\\text\{[^{}]*\}/.exec(source.slice(x.start, x.end + 12));
      return m && m[0].length > x.end - x.start && clean.slice(x.start, x.end) !== source.slice(x.start, x.end)
        ? { ...x, end: x.start + m[0].length }
        : x;
    };
    out.push({
      start,
      end: Math.max(end, ...[stated, ...parts].map((x) => whole(x).end)),
      stated: whole(stated),
      parts: parts.map(whole),
      ok: !!ok,
      value: mid,
      share: gap / size,
      shown: `${shown} = ${show(mid, value.kind === 'share' ? stated.kind : value.kind, stated.raw)}, not ${stated.raw.trim()}`
    });
  }
}
