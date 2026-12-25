// Finds figures and dates in text. Each one gets an interval that says what the page really tells us:
// "$1.2 million" means anywhere from 1.15 to 1.25 million, so rounding can never look like a contradiction.
import { wordsToNumber, WORDS } from './words.js';
import { SIGN, LARGER, DONE, styleOf } from './currency.js';
import { once } from './once.js';

const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const YEAR = '(?:1[89]|20)\\d\\d';
export const SCALE = {
  thousand: 1e3, k: 1e3, million: 1e6, mm: 1e6, m: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12, crore: 1e7,
  crores: 1e7, cr: 1e7, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5
};
const TIME = {
  day: 'day',
  days: 'day',
  week: 'week',
  weeks: 'week',
  month: 'month',
  months: 'month',
  year: 'year',
  years: 'year',
  hour: 'hour',
  hours: 'hour'
};

export const DATE = new RegExp(
  `\\b(?<m1>${MONTH})\\.?\\s+(?<d1>\\d{1,2})(?:st|nd|rd|th)?,?\\s+(?<y1>${YEAR})\\b` +
    `|\\b(?<d2>\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+of\\s+)?(?<m2>${MONTH})\\.?,?\\s+(?<y2>${YEAR})\\b` +
    `|\\b(?<y3>${YEAR})-(?<m3>\\d\\d)-(?<d3>\\d\\d)\\b` +
    `|\\b(?<a4>\\d{1,2})/(?<b4>\\d{1,2})/(?<y4>${YEAR})\\b`,
  'gi'
);
const NUMBER = new RegExp(
  `(?<neg>\\(|[-\\u2212\\u2013])?\\s?(?<cur>${SIGN})?(?<n>\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)` +
    `(?<x>\\s?(?:%|per\\s?cent\\b|bps\\b|basis points\\b|[x\\u00d7](?![A-Za-z0-9])|${LARGER}))?(?<done>${DONE})?`,
  'gi'
);
// "From $1.2 to $1.5 million", "$2, $3 and $4 million", "20 and 30%": the word stands behind one of them.
const WORD = `(?<x>%|per\\s?cent\\b|${LARGER})`;
const LATER = new RegExp(
  `^(?:,\\s+${SIGN}?[\\d.,]*\\d)*,?\\s+(?<link>and|or|to)\\s+(?:about |approximately |nearly |around |almost )?${SIGN}?(?<n>[\\d.,]*\\d)\\s?${WORD}`,
  'i'
);
const EARLIER = new RegExp(`(?<n>\\d[\\d.,]*)\\s?${WORD},?\\s+(?<link>and|or|to)\\s+$`, 'i');
const SYMBOL = new RegExp(`${SIGN}$`, 'i');
const FALLING = /\b(?:from|fell|fall\w*|decreas\w*|drop\w*|declin\w*|reduc\w*|cut|lower\w*|down)\b[^.;]*$/i;
// "Power - $450" is a name and its amount, "- $450" alone and "is - $450" are less than nothing
const BEHIND_A_NAME =
  /(?:[)*_"\u201d]|(?<!\p{L})(?!(?:is|are|was|were|be|of|to|at|by|from|equals|than|and|or)\s)\p{L}+)\s+$/iu;
// Figures that name a place rather than an amount: "Section 5.3", "Form 10-K", "No. 4".
const NAMES_A_PLACE =
  /(?:sections?|§+|articles?|clauses?|paragraphs?|paras?|exhibits?|schedules?|items?|parts?|nos?\.?|numbers?|rules?|forms?|chapters?|titles?|pages?|pp?\.|annex(?:es)?|appendix|tabs?|lines?|notes?|steps?|phases?|versions?|v\.|ein|suite|floor|tel|fax|id|zip|docket|case|file|invoice|#|u\.s\.c\.?|c\.f\.r\.?|f\.\d?d?|cir\.|stat\.|reg\.|[a-z]\.\s?(?:2d|3d|4th)|asc|ifrs|ias|lot|unit|apt\.?|box)\s*[§#:.]?\s*$/i;
// "$34,860(1)": an amount with the mark of a footnote
const NOTED = /(?:[$\u20ac\u00a3\u00a5\u20b9]\s?\d[\d,.]*|\d,\d{3}(?:\.\d+)?|\d\s?%)$/;
const LEVELS = '\\d{1,3}(?:\\.\\d{1,3})*(?:\\([\\da-zA-Z]{1,4}\\))*';
// "Section 4.2(b)", "§ 5", "Clause 7:"
const PLACE = `(?:[Ss]ection|SECTION|Sec\\.|[Aa]rticle|ARTICLE|Art\\.|[Cc]lause|CLAUSE|[Pp]aragraph|Para\\.|§+)\\s*${LEVELS}[.:)]?`;
const ITEM = [
  // "4.2" and "4.2(b)", but not "4.2 Million"
  `\\d{1,3}(?:\\.\\d{1,3})+(?:\\([\\da-zA-Z]{1,4}\\))*[.:)]?(?!\\s+(?:Million|Billion|Lakhs?|Lacs?|Crores?|Percent|Points?|Times|Hours?|Days?|Weeks?|Months?|Years?|Acres?|Shares?|Units?|Miles?)\\b)`,
  // "(a)", "12.", "4.2.", "iv)"
  '(?:[(\\[](?:\\d{1,3}|[a-zA-Z]|[ivxlIVXL]{1,5})[)\\]])+[.:]?',
  `(?:${LEVELS}|[a-zA-Z]|[ivxlIVXL]{1,5})[.)]`,
  // "3 The Buyer pays", "3 – The Buyer pays"
  '\\d{1,3}(?=[*_]*\\s+(?:[-–—:]\\s|(?:The|An?|This|These|There|Each|Every|Any|All|No|If|In|On|At|For|Upon|Where|When|Subject|Unless|Except|It|We|You|I|He|She|They|Both|Our|Your|My)\\b))'
].join('|');
const LEAD = new RegExp(
  // a bullet, an opening quotation mark, bold letters
  '^\\s*(?:[-*•·▪–>#]+\\s+|["“\'‘*_]+)*' +
    // "4.2 (a) The fee"
    `(?:(?:(?:${PLACE}|${ITEM})[*_]*\\s+(?:[-–—:]\\s+)?){1,3}` +
    '(?=["“\'(\\[*_]*(?:\\p{Lu}|(?:the|any|if|where|when|subject|such|upon|unless|all|an?|each|every|in|on|for|at|to|by|with|its?|this|that|these|those|one|two|three)\\b))["“\'*_]*)?' +
    // "WHEREAS, the Buyer"
    '(?:(?:WHEREAS|Whereas)[,;:]?\\s+)?',
  'u'
);
/** Where the text of a paragraph begins: behind its number, its bullet or its opening quotation mark. */
export const lead = (text) => LEAD.exec(text)[0].length;

// "[1]" and "[2, 3]" behind a statement, but not "within [30] days"
const MARK = '\\[\\d{1,3}(?:\\s?[,;–-]\\s?\\d{1,3})*\\]';
const SOURCE = `(?<=\\S\\s?)${MARK}(?!\\s*(?:[%$]|(?!(?:and|or|but|which|while|as|so)\\b)\\p{Ll}))`;
// "+1 212 555 0143", "(212) 555-0143"
const PHONE =
  '(?<![\\d$€£₹])(?:\\+\\d{1,3}[\\s.-]?(?:\\(\\d{1,5}\\)|\\d{1,5})(?:[\\s.-]\\d{2,5}){1,4}|\\(\\d{3}\\)\\s?\\d{3}[-.\\s]\\d{4}|\\d{3}(?<dash>[-.])\\d{3}\\k<dash>\\d{4})(?![\\d%])';
const ASIDE = new RegExp(`${SOURCE}|${PHONE}`, 'gu');
const MARKS = new RegExp(`\\s?${MARK}`, 'g');
/** The words of a passage without the marks of sources. */
export const unmarked = (words) => words.replace(MARKS, '');
/** Tells whether a place in a text holds no figure of it: its own number, the mark of a source or a phone number. */
export function asides(text) {
  const own = lead(text);
  const spans = /\[\d|\+\d|\d[-.\s]\d{4}/.test(text)
    ? [...text.matchAll(ASIDE)].map((m) => [m.index, m.index + m[0].length])
    : [];
  let i = 0;
  return (at) => {
    while (i && spans[i - 1][1] > at) i--;
    while (i < spans.length && spans[i][1] <= at) i++;
    return at < own || (i < spans.length && spans[i][0] <= at);
  };
}
const LAW_REPORT =
  /^\s*(?:U\.?\s?S\.?\s?C|C\.?\s?F\.?\s?R|F\.\s?(?:2d|3d|4th|Supp)|Fed\.|S\.\s?Ct|Stat\.|A\.\s?[23]d|S\.W\.|N\.E\.|P\.\s?[23]d)/;
const ROUGH =
  /(?:approximately|approx\.?|about|roughly|~|nearly|almost|around|circa|some|over|under|more than|less than|up to|at least|approach(?:es|ed|ing)|close to|just short of|just shy of|upwards of|in excess of)\s*$/i;

export const day = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
export const fromDay = (n) => {
  const x = new Date(n * 864e5);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), w: x.getUTCDay() };
};
export const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const monthNumber = (name) =>
  MONTHS.findIndex((m) => m.startsWith(name.toLowerCase().replace('.', '').slice(0, 3))) +
  1;
export const showDate = (n) => {
  const { y, m, d } = fromDay(n);
  return `${d} ${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)} ${y}`;
};

function readDate(g) {
  const make = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m) ? day(y, m, d) : null);
  if (g.m1) {
    const v = make(+g.y1, monthNumber(g.m1), +g.d1);
    return v === null ? null : [v, v];
  }
  if (g.m2) {
    const v = make(+g.y2, monthNumber(g.m2), +g.d2);
    return v === null ? null : [v, v];
  }
  if (g.y3) {
    const v = make(+g.y3, +g.m3, +g.d3);
    return v === null ? null : [v, v];
  }
  // 03/04/2024 is 4 March to an American and 3 April to everyone else. Keep both.
  const both = [make(+g.y4, +g.a4, +g.b4), make(+g.y4, +g.b4, +g.a4)].filter((v) => v !== null).sort((a, b) => a - b);
  return both.length ? [both[0], both.at(-1)] : null;
}

// what stands between two amounts of one line
const LINE = '(?:[^.;\\n]|\\.(?!\\s)|(?<=[Rr]s)\\.){0,60}';
const DEBIT = [new RegExp(`\\d\\s?Dr\\b${LINE}$`), new RegExp(`^${LINE}\\d\\s?Dr\\b`)];
/** Whether a debit stands beside an amount: "₹800 Dr | ₹45,000 Cr". */
const besideDebit = (text, from, to) =>
  DEBIT[0].test(text.slice(Math.max(0, from - 80), from)) ||
  DEBIT[1].test(text.slice(to, to + 80));

function readNumber(m, text, table) {
  const g = m.groups;
  const raw = g.n;
  const written = g.x ?? (table ? '' : borrowed(g, text, m.index + m[0].length));
  const x = written.trim().toLowerCase().replace(/\s+/g, ' ');
  const places = raw.includes('.') ? raw.split('.')[1].length : 0;
  let factor = 1;
  let kind = g.cur ? 'money' : 'number';
  // "296 m" is a length
  if (/^(%|per ?cent)$/.test(x)) {
    factor = 0.01;
    kind = 'percent';
  } else if (/^(bps|basis points)$/.test(x)) {
    factor = 0.0001;
    kind = 'percent';
  } else if (x === 'x' || x === '×') kind = 'multiple';
  // "\u20b945,000.00 Cr" is a credit, and so is "\u20b945,000 Cr" beside a debit
  else if (x === 'cr' && ((places === 2 && /,/.test(raw)) || besideDebit(text, m.index, m.index + m[0].length)))
    factor = 1;
  else if (x in SCALE && !(x === 'm' && !g.cur && !/M$/.test(written))) factor = SCALE[x];
  const half = (10 ** -places * factor) / 2;
  const end = m.index + m[0].length;
  // "($750,000)" is a loss in a table and in the line "Returns: ($750,000)", but in a sentence it only repeats the
  // words before it.
  const minus =
    (g.neg === '-' && !(/^-\s/.test(m[0]) && BEHIND_A_NAME.test(text.slice(Math.max(0, m.index - 12), m.index)))) ||
    g.neg === '\u2212' ||
    (g.neg === '\u2013' && g.cur && opensCell(text, m.index)) ||
    (
      g.neg === '(' &&
      text[end] === ')' &&
      (
        table
          ? kind === 'money' || /[.,]/.test(raw) || (opensCell(text, m.index) && /^\)\s*(?:\||$)/.test(text.slice(end)))
          : g.cur &&
              /[\p{L})%][*_"\u201d]*:\s?$/u.test(text.slice(Math.max(0, m.index - 8), m.index)) &&
              /^\)\s*(?:\n|$)/.test(text.slice(end, end + 40))
      )
    );
  const v = (minus ? -1 : 1) * Number(raw.replace(/,/g, '')) * factor;
  return { value: v, lo: v - half, hi: v + half, kind, ...(factor > 1 && { scale: factor }) };
}

/**
 * The word "million" or "%" that a figure shares with the one next to it, or nothing. The two have to be of the same
 * order, so "from $500 to $1 million" means 500 dollars. A sum of dollars and cents has two decimals, so "$2.2" lacks
 * its word.
 */
function borrowed(g, text, end) {
  const own = Number(g.n.replace(/,/g, ''));
  if (!own || own >= 1000) return '';
  const tenths = /^\d+\.\d$/.test(g.n);
  const after = text.slice(end, end + 90);
  const before = text.slice(Math.max(0, end - g.n.length - 50), end - g.n.length).replace(SYMBOL, '');
  const m = LATER.exec(after) ?? (tenths && !/^\s*(?:per|each|an?|\/)\b/i.test(after) && EARLIER.exec(before));
  if (!m) return '';
  const { x, n, link } = m.groups;
  if (/^[%p]/i.test(x)) return g.cur || own > 100 ? '' : x;
  const times = own / Number(n.replace(/,/g, ''));
  const falls = link.toLowerCase() !== 'to' || FALLING.test(before);
  const near = tenths ? times > 0.01 && times < 100 : times > 0.1 && times < (falls ? 10 : 1.001);
  return near ? x : '';
}

/**
 * The words right before a position. Some papers are one paragraph of 700,000 characters. Whoever reads all of it again
 * before every figure needs seconds for them, or minutes.
 */
export const upTo = (text, at, most = 400) => text.slice(Math.max(0, at - most), at);
/** True when only spaces stand between a position and a bar, or the beginning of the text. */
function opensCell(text, at) {
  const before = text.slice(0, at).trimEnd();
  return !before || before.endsWith('|');
}

/** All figures and dates in a piece of text, left to right. */
export function quantities(text, { table = false } = {}) {
  const out = [];
  for (const m of text.matchAll(DATE)) {
    const v = readDate(m.groups);
    if (v)
      out.push({
        raw: m[0],
        start: m.index,
        end: m.index + m[0].length,
        value: v[0],
        lo: v[0],
        hi: v[1],
        kind: 'date'
      });
  }
  const dates = [...out];
  const aside = table ? () => false : asides(text);
  let next = 0; // the first date that does not end before the number
  for (const m of text.matchAll(NUMBER)) {
    const g = m.groups;
    const body = (g.cur ?? '') + g.n + (g.x ?? '') + (g.done ?? '');
    const end = m.index + m[0].length;
    const start = end - body.length;
    if (aside(start)) continue;
    while (dates[next]?.end <= start) next++;
    if (dates[next]?.start < end) continue;
    const before = text.slice(Math.max(0, start - 24), start);
    const after = text.slice(end, end + 24);
    if (!g.cur && /[A-Za-z0-9][-–/.]$|[A-Za-z]$/.test(before)) continue;
    // the mark itself
    if (
      /^\d{1,2}$/.test(body) &&
      /\($/.test(before) &&
      /^\)/.test(after) &&
      (
        NOTED.test(before.slice(0, -1)) ||
        (table && /^\)\s*(?:\||$)/.test(after) && NOTED.test(before.slice(0, -1).trimEnd()))
      )
    )
      continue;
    // "$1,435.37/day" is an amount
    if (
      !g.x &&
      /^(?:[-–/][A-Za-z0-9]|[A-Za-z]|\.\d|\()/.test(after) &&
      !(g.cur && /^\/\s?[a-z]/i.test(after)) &&
      !(/^\(\d{1,2}\)/.test(after) && NOTED.test(body))
    )
      continue;
    if (!g.cur && !g.x && (LAW_REPORT.test(after) || NAMES_A_PLACE.test(before))) continue;
    const q = readNumber(m, text, table);
    const unit = /^\)?[\s-]*(business |banking |trading |working |court )?(?:calendar |consecutive )?(days?|weeks?|months?|years?|hours?)\b/i.exec(
      after
    );
    if (q.kind === 'number' && !table) {
      const plain = !/[.,]/.test(g.n) && !q.scale;
      if (plain && q.value >= 1900 && q.value <= 2100) continue;
      if (plain && Math.abs(q.value) < 10 && !unit) continue;
    }
    if (unit && q.kind === 'number') {
      q.unit = TIME[unit[2].toLowerCase()];
      if (unit[1]) q.working = true;
    }
    if (ROUGH.test(before)) {
      const w = Math.abs(q.value) * 0.005;
      q.lo -= w;
      q.hi += w;
      q.rough = true;
    }
    // "Rs. 1 crore 25 lakhs" is one amount
    const last = out.at(-1);
    if (
      !g.cur &&
      q.scale < last?.scale &&
      q.value < last.scale &&
      (last.kind === 'money' ? /^\s*(?:and\s+)?$/i : /^\s*$/).test(text.slice(last.end, start))
    ) {
      const [value, lo, hi] = [last.value + q.value, last.value + q.lo, last.value + q.hi];
      out.push({ ...out.pop(), raw: text.slice(last.start, end), end, value, lo, hi, scale: q.scale });
    } else out.push({ raw: text.slice(start, end), start, end, ...q });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The figures of one passage of a file. Many checks ask for them, so they are read once. */
export const figuresOf = once((block) => quantities(block.text, { table: !!block.cells }));

/**
 * Reads one figure that is given on its own, such as "$1.2 million", "thirty", "2/3", "3 March 2024" or "9:30 am" (in
 * hours).
 * Used by the checker.
 */
export function readQuantity(raw) {
  const time = /^\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?\s*$/i.exec(raw);
  if (time) {
    const v = (+time[1] % 12) + (/p/i.test(time[3]) ? 12 : 0) + (+time[2] || 0) / 60;
    return { raw, value: v, lo: v, hi: v, kind: 'clock' };
  }
  const share = /^\s*(\d{1,2})\s?\/\s?(\d{1,3})\s*$/.exec(raw);
  if (share && +share[2]) {
    const v = share[1] / share[2];
    return { raw, value: v, lo: v, hi: v, kind: 'number' };
  }
  const all = quantities(raw, { table: true });
  if (all.length === 1) return all[0];
  if (all.length) return null;
  const m = new RegExp(`^\\s*(${WORDS})\\s*(?:of\\s+(?:one|1)\\s+)?(per\\s?cent)?`, 'i').exec(raw);
  const v = m && wordsToNumber(m[1]);
  if (v === null || v === undefined) return null;
  const f = m[2] ? 0.01 : 1;
  return { raw, value: v * f, lo: v * f, hi: v * f, kind: m[2] ? 'percent' : 'number' };
}

/**
 * Shows a computed value the way the page would, with the currency and the grouping of a figure that stands beside it:
 * "\u20b918,00,000" where the page has "\u20b919,00,000".
 */
export function show(value, kind = 'number', like = '') {
  if (kind === 'date') return showDate(Math.round(value));
  if (kind === 'percent') return `${trim(value * 100, 3)}%`;
  if (kind === 'multiple') return `${trim(value, 3)}x`;
  // $7,124.30, but $7,124
  const [sign, grouping] = styleOf(like);
  const s = Math.abs(value).toLocaleString(grouping, {
    maximumFractionDigits: 2,
    ...(kind === 'money' && Math.round(value * 100) % 100 && { minimumFractionDigits: 2 })
  });
  return `${value < 0 ? '-' : ''}${kind === 'money' ? sign : ''}${s}`;
}
const trim = (v, d) => String(Number(v.toFixed(d)));
