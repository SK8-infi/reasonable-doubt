// The trusted checker. It contains no AI and trusts nothing it is given.
//
// A doubt arrives as { rule, exhibits, proof }. For every doubt the kernel
//   1. finds each quoted passage, letter for letter, at the stated place in the source files,
//   2. reads each figure again from those quotes, ignoring any value the proposer wrote down,
//   3. redoes the reasoning from scratch.
// A doubt that fails any step is thrown away. Everything else in this project (the pattern checks and the language
// models) can only propose. Keep this file small enough to read in one sitting: it is the only part you have to trust.
import { readQuantity, quantities, show, showDate, fromDay, daysIn, monthNumber } from './quantity.js';
import { distance } from './words.js';
import { words, align } from './align.js';
import { equations, unwrap } from './equation.js';
import { deadlines, daysApart } from './deadline.js';
import { namesIn, countedFrom, oneDate } from './events.js';
import { shift } from './calendar.js';
import { once } from './once.js';

const fail = (why) => ({ ok: false, why });
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pass = (shown) => ({ ok: true, shown });
const apart = (a, b) => a.hi < b.lo - 1e-9 * Math.abs(b.lo) || b.hi < a.lo - 1e-9 * Math.abs(a.lo);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// "[insert the date]" is a blank, "[INSERTED: the new words]" marks a change
export const BLANK =
  /\[\s*(?:[●•_*\u2022\u25cf-]+|tbd|tbc|insert(?!ed\b|ion\b|\s*:)[^\]]*|to be (?:completed|confirmed|determined)[^\]]*|x{2,}|date|name|amount)\s*\]|(?<![_\w])_{4,}(?!_)/i;
const LONG = 40; // figures of a sum that is shown in full, and passages that are looked up one by one
// what stands before a limit: "\u2264 4.25x", "not more than 5%", "Minimum Coverage Ratio | 1.25x"
export const BOUND =
  /(?:(?<most>\u2264|<=?)|(?<least>\u2265|>=?))\s*$|\b(?:(?<upper>max(?:imum)?|not\s+(?:to\s+exceed|more\s+than|greater\s+than)|no\s+(?:more|greater)\s+than|at\s+most)|(?<lower>min(?:imum)?|(?:not|no)\s+less\s+than|at\s+least))\b[^\d|]{0,60}(?:\|\s*)?$/iu;
export const KEPT =
  /^\W*(?:yes|in\s+compliance|compl(?:iant|ies|ied)|pass(?:ed|es)?|met|satisfied|within\s+(?:the\s+)?(?:limits?|covenant|range))\b/iu;
export const BROKEN =
  /^\W*(?:no|not\s+(?:in\s+)?(?:complian\w+|met|satisfied|within)|non-?\s?complian\w+|fail(?:s|ed|ure)?|breach(?:ed)?|violat\w+|exceed(?:s|ed)?)\b/iu;
/** "Maximum Leverage Ratio (\u00a77.11(a)) | 4.25x" without the remarks in brackets, which may hold numbers. */
export const unbracketed = (s) => s.replace(/\((?:[^()]|\([^()]*\))*\)/g, ' ');
const squash = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}%$€£₹.]+/gu, ' ').trim();

/** Formulas use exhibit figures by name (a, b, c...) with + - * / and brackets, plus plain constants such as 12. */
export function evaluate(formula, values) {
  const t = formula.match(/[a-z]\d*|\d+(?:\.\d+)?|[-+*/()]/g) ?? [];
  if (t.join('') !== formula.replace(/\s+/g, '')) throw new Error('unreadable formula');
  let i = 0;
  const used = new Set();
  const atom = () => {
    const x = t[i++];
    if (x === '(') {
      const v = sum();
      if (t[i++] !== ')') throw new Error('missing bracket');
      return v;
    }
    if (x === '-') {
      const v = atom();
      return { lo: -v.hi, hi: -v.lo };
    }
    if (/^\d/.test(x ?? '')) return { lo: +x, hi: +x };
    if (!values[x]) throw new Error(`unknown figure ${x}`);
    used.add(x);
    return { lo: values[x].lo, hi: values[x].hi };
  };
  const corners = (a, b, f) => {
    const p = [f(a.lo, b.lo), f(a.lo, b.hi), f(a.hi, b.lo), f(a.hi, b.hi)];
    return { lo: Math.min(...p), hi: Math.max(...p) };
  };
  const product = () => {
    let v = atom();
    while (t[i] === '*' || t[i] === '/') {
      const op = t[i++];
      const b = atom();
      if (op === '/' && b.lo <= 0 && b.hi >= 0) throw new Error('division by zero');
      v = corners(v, b, op === '*' ? (p, q) => p * q : (p, q) => p / q);
    }
    return v;
  };
  const sum = () => {
    let v = product();
    while (t[i] === '+' || t[i] === '-') {
      const op = t[i++];
      const b = product();
      v = op === '+' ? { lo: v.lo + b.lo, hi: v.hi + b.hi } : { lo: v.lo - b.hi, hi: v.hi - b.lo };
    }
    return v;
  };
  const v = sum();
  if (i !== t.length) throw new Error('unreadable formula');
  return { ...v, used };
}

function counted(p, ex, files, wrong) {
  const { quote } = ex[0];
  const text = locate(files, ex[0])?.text ?? '';
  // a few sentences of a long paragraph count on their own, unless the rest of it gives a reason
  const e = [...deadlines(text), ...daysApart(text), ...daysApart(quote, text.replace(quote, '\n'))].find(
    (x) => x.shown === p.working && quote.includes(x.to.raw) && quote.includes(x.from.raw)
  );
  return !e ? fail('the passage has no such dates') : wrong(e) ? pass(e.shown) : fail('the dates agree');
}

/**
 * "$31.4 million: $29.2 million in cash and $2.2 in shares". Where one figure has the word "million", another may be
 * meant with it. True when some such reading fits.
 */
function elliptic(q, fits) {
  const bare = Object
    .keys(q)
    .filter((n) => /^(?:money|number)$/.test(q[n].kind) && !q[n].scale && Math.abs(q[n].value) < 1000)
    .slice(0, 8);
  const scales = new Set(Object.values(q).map((v) => v.scale).filter(Boolean));
  for (const s of scales)
    for (let bits = 1; bits < 1 << bare.length; bits++) {
      const read = { ...q };
      bare.forEach((n, i) => {
        const { value, lo, hi } = q[n];
        if (bits & (1 << i)) read[n] = { ...q[n], value: value * s, lo: lo * s, hi: hi * s };
      });
      if (fits(read)) return true;
    }
  return false;
}

/**
 * Nobody reads a sum of 300 amounts. Its first and last ones show what was added up, and the exhibits have them all.
 */
function shortened(sum) {
  const all = sum.split(' + ');
  if (all.length <= LONG) return sum;
  return `${all.slice(0, 5).join(' + ')} + \u2026 + ${all.slice(-3).join(' + ')} (${all.length.toLocaleString('en-US')} figures)`;
}

// Each rule gets p (the proof), q (figures read again from the quotes, by name), ex (the exhibits) and the files.
const RULES = {
  // The same amount written twice, in words and in digits, side by side.
  'words-digits': (p, q) => {
    const { w, d } = q;
    const share = w.value < 1 && d.kind === 'percent' && w.kind === 'number';
    const half = share ? d.hi - d.lo : /\./.test(d.raw) ? (d.hi - d.lo) / 2 : 0;
    const same = (a, b) => Math.abs(a - Math.abs(b)) <= Math.max(half, 1e-6 * Math.max(1, Math.abs(b))) + 1e-12;
    // "five percent (5%)", "fifty cents ($0.50)", but not "fifty dollars ($5,000)"
    const rate = [w, d].some((x) => x.kind === 'percent');
    const factors = [1, ...(rate || w.value < 1 ? [100] : []), ...(rate || d.value < 1 ? [0.01] : [])];
    if (factors.some((k) => same(w.value * k, d.value))) return fail('the words and the digits agree');
    // the brackets belong to the sentence, not to the sign
    const words = show(w.value, d.kind === 'money' || share ? d.kind : w.kind, d.raw);
    const digits = show(w.value < 0 ? d.value : Math.abs(d.value), d.kind, d.raw);
    return pass(`words: ${words}; digits: ${digits}`);
  },
  // Two statements of one quantity. That they are meant to be the same is a premise, and the report says so.
  'same-quantity': (p, q) => {
    const { a, b } = q;
    if (a.kind !== b.kind && ![a.kind, b.kind].every((k) => k === 'money' || k === 'number'))
      return fail('the two figures are of different kinds');
    if (!apart(a, b) || elliptic(q, (x) => !apart(x.a, x.b)))
      return fail('the two figures agree once rounding is allowed for');
    const gap = Math.abs(b.value - a.value);
    const far = a.kind === 'date' ? `${gap} days apart` : `a difference of ${show(gap, a.kind, a.raw)}`;
    return pass(`${a.raw} against ${b.raw}: ${far}`);
  },
  // Two statements of one fact that is not a figure, such as a name, a title or a reference number.
  'same-fact': (p, q, ex) => {
    const [a, b] = (p.values ?? []).map((v, i) => (ex[i]?.quote.includes(v) ? squash(v) : ''));
    if (!a || !b) return fail('the two values are not in the quoted passages');
    return a === b || a.includes(b) || b.includes(a)
      ? fail('the two values agree')
      : pass(`"${p.values[0]}" against "${p.values[1]}"`);
  },
  // A stated figure against a formula of other stated figures.
  formula: (p, q) => {
    const size = (v) => (v.hi < 0 ? { ...v, lo: -v.hi, hi: -v.lo } : v);
    const sizes = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, size(v)]));
    // 24 payments are exactly 24, and so is a rate that a contract sets. "$2 million" is exactly that only if the proof
    // says so, and then the doubt says it too.
    for (const n of p.exact ? Object.keys(q) : p.whole ?? [])
      if (
        (p.exact || (q[n]?.kind === 'number' && Number.isInteger(q[n].value)) || (p.rate && q[n]?.kind === 'percent')) &&
        (p.rate || q[n]?.kind !== 'percent') &&
        !q[n].rough
      )
        q[n] = sizes[n] = { ...q[n], lo: q[n].value, hi: q[n].value };
    let r;
    let plain;
    try {
      r = evaluate(p.formula, q);
      plain = evaluate(p.formula, sizes);
    } catch (e) {
      return fail(e.message);
    }
    const x = q[p.stated];
    if (!x || r.used.has(p.stated) || !r.used.size)
      return fail('the formula must use other figures than the stated one');
    // Accounts write deductions in brackets, and people disagree on whether to add or subtract them. Either way counts.
    if (!apart(x, r) || !apart(size(x), size(r)) || !apart(size(x), size(plain)))
      return fail('the figures add up once rounding is allowed for');
    if (elliptic(q, (all) => !apart(all[p.stated], evaluate(p.formula, all))))
      return fail('the figures add up once "million" is read with all of them');
    const points = Object.fromEntries(Object.entries(q).map(([n, v]) => [n, { lo: v.value, hi: v.value }]));
    const exact = evaluate(p.formula, points).lo;
    const written = (v) => v.value < 0 && !/^[-(]/.test(v.raw) ? `(${v.raw.trim()})` : v.raw.trim();
    const words = p.formula.replace(/(?<=[^\s(])([-+*/])(?=[^\s)])/g, ' $1 ').replace(/ \* /g, ' \u00d7 ').replace(
      /[a-z]\d*/g, // "12 x" is a number with the sign of what follows
      (n) => written(q[n]).replace(/\s?[x\u00d7]$/, '')
    );
    const sum = /^[a-z]\d*(?:\+[a-z]\d*)*$/.test(p.formula) ? shortened(words) : words;
    return pass(`${sum} = ${show(exact, x.kind, x.raw)}, not ${written(x)}`);
  },
  // Arithmetic the text writes out itself. The passage is read again here, and the equation has to be in it and has to
  // fail.
  equation: (p, q, ex, files) => {
    const all = equations(locate(files, ex[0])?.text ?? '');
    const e = all.find((x) => x.shown === p.working && unwrap(ex[0].quote).includes(x.stated.raw.trim()));
    return !e ? fail('the passage has no such working') : e.ok ? fail('the working is right') : pass(e.shown);
  },
  // A deadline or a waiting period that the text works out itself. The passage is read and counted again here.
  deadline: (p, q, ex, files) => counted(p, ex, files, (e) => e.certain && !e.ok),
  'time-limit': (p, q, ex, files) => counted(p, ex, files, (e) => !e.ok || e.holiday),
  // The same, counted from a day that the paper gives a name, as in "150 days after the Petition Date". The second
  // passage has to give that day its date, and the paper no other one.
  'named-day': (p, q, ex, files) => {
    const x = namesIn(locate(files, ex[1] ?? {})?.text ?? '').find((x) => x.name === p.name && x.date === p.date);
    if (!x || !ex[1].quote.includes(x.date)) return fail('the second passage does not give the day its date');
    if (!oneDate(files.find((f) => f.name === ex[1].file), x.name)) return fail('the paper gives this day two dates');
    const e = countedFrom(locate(files, ex[0]).text, x.name, x.date).find(
      (y) => y.shown === p.working && ex[0].quote.includes(y.to.raw) && ex[0].quote.includes(y.from.raw)
    );
    return !e ? fail('the passage has no such dates') : e.ok && !e.holiday ? fail('the dates agree') : pass(e.shown);
  },
  // A date that ought to be another date plus or minus a period, both taken from the page.
  'date-shift': (p, q) => {
    const { from, to, period } = q;
    const unit = period.unit;
    if (from.kind !== 'date' || to.kind !== 'date' || from.lo !== from.hi || to.lo !== to.hi)
      return fail('not two single dates');
    if (!['day', 'week', 'month', 'year'].includes(unit) || period.working) return fail('not a calendar period');
    const n = (p.minus ? -1 : 1) * period.value;
    const want = shift(from.value, n, unit);
    const slack = Math.min(p.slack ?? 1, 45);
    if (Math.abs(to.value - want) <= slack) return fail('the dates agree');
    const sum = `${showDate(from.value)} ${n < 0 ? 'minus' : 'plus'} ${many(Math.abs(n), unit)}`;
    return pass(`${sum} is ${showDate(want)}, not ${showDate(to.value)}`);
  },
  // A number of days that ought to be the time between two dates. Counting both ends or only one is accepted.
  'day-count': (p, q) => {
    const { from, to, n } = q;
    const days = to.value - from.value;
    if (from.kind !== 'date' || to.kind !== 'date' || from.lo !== from.hi || to.lo !== to.hi || n.kind !== 'number')
      return fail('needs two single dates and a number');
    if (n.value >= Math.abs(days) - (n.rough ? 3 : 0) && n.value <= Math.abs(days) + 1 + (n.rough ? 3 : 0))
      return fail('the count is right');
    const count = `${Math.abs(days)} days, or ${Math.abs(days) + 1} counting both ends`;
    return pass(`${showDate(from.value)} to ${showDate(to.value)} is ${count}, not ${n.raw.trim()}`);
  },
  // "Monday, March 3, 2025" when that day was not a Monday.
  weekday: (p, q, ex) => {
    const real = WEEKDAYS[fromDay(q.date.value).w];
    if (q.date.kind !== 'date' || q.date.lo !== q.date.hi) return fail('no single date');
    if (!new RegExp(`\\b${p.weekday}\\b`, 'i').test(ex[0].quote) || !WEEKDAYS.includes(p.weekday))
      return fail('the weekday is not in the quote');
    return real === p.weekday
      ? fail('the weekday is right')
      : pass(`${showDate(q.date.value)} was a ${real}, not a ${p.weekday}`);
  },
  // "February 30".
  'no-such-date': (p, q, ex) => {
    const m = /^([A-Za-z]+)\.? (\d{1,2})(?:,? (\d{4}))?$/.exec(p.date);
    const n = /^(\d{1,2}) ([A-Za-z]+)(?: (\d{4}))?$/.exec(p.date);
    const [name, day, year] = m ? m.slice(1) : n ? [n[2], n[1], n[3]] : [];
    const month = name && monthNumber(name);
    if (
      !month ||
      !squash(ex[0].quote).replace(/(?<=\d)(?:st|nd|rd|th)\b/g, '').replace(/\bday of /g, '').includes(squash(p.date))
    )
      return fail('the date is not in the quote');
    const most = daysIn(year ? +year : 2024, month);
    return +day > most ? pass(`that month has ${most} days${year ? ` in ${year}` : ''}`) : fail('the date exists');
  },
  // "not less than 60 nor more than 30 days".
  'empty-range': (p, q) =>
    q.min.lo > q.max.hi && q.min.kind === q.max.kind
      ? pass(
          q.min.kind === 'date'
            ? `${q.max.raw} is before ${q.min.raw}`
            : `nothing is at least ${q.min.raw} and at most ${q.max.raw}`
        )
      : fail('the range is possible'),
  // "Ann owns 60% and Bob owns 50%".
  'over-whole': (p, q, ex) => {
    const all = Object.values(q);
    if (all.length < 2 || ex.length > 1 || all.some((x) => x.kind !== 'percent'))
      return fail('not shares in one passage');
    if (new Set(all.map((x) => x.start)).size < all.length) return fail('one share is counted twice');
    const add = (k) => all.reduce((v, x) => v + x[k], 0);
    return add('lo') > 1 + 1e-9
      ? pass(`${all.map((x) => x.raw.trim()).join(' + ')} = ${show(add('value'), 'percent')}`)
      : fail('the shares fit into the whole');
  },
  // "\u2264 4.25x | 4.39x | In Compliance": a limit, a figure beyond it, and a verdict that denies it. Or the other way
  // round. The limit itself is exact.
  'broken-limit': (p, q, ex) => {
    const { value: x, limit } = q;
    const { quote } = ex[0];
    const way = limit.start >= 0 && BOUND.exec(unbracketed(quote.slice(0, limit.start)))?.groups;
    const [kept, broken] = [KEPT, BROKEN].map((re) => re.test(p.verdict ?? ''));
    if (ex.length > 1 || !way || x.start === limit.start || kept === broken || !quote.includes(p.verdict))
      return fail('not a limit, a figure and a verdict in one passage');
    if (x.kind !== limit.kind || x.unit !== limit.unit) return fail('the two figures are of different kinds');
    const most = !!(way.most || way.upper);
    const beyond = most ? x.lo > limit.value : x.hi < limit.value;
    const inside = most ? x.hi <= limit.value : x.lo >= limit.value;
    if (!(kept ? beyond : inside)) return fail('the verdict fits the figures once rounding is allowed for');
    const side = x.value > limit.value ? 'more than' : x.value < limit.value ? 'less than' : 'exactly';
    return pass(`${x.raw.trim()} is ${side} ${limit.raw.trim()}, the ${most ? 'most' : 'least'} that is allowed`);
  },
  // Something that is not in the files. The terms searched for are part of the proof, and the search is run again here.
  absent: (p, q, ex, files) => {
    if (!p.terms?.length) return fail('no search terms');
    const hay = files.filter((f) => !p.files || p.files.includes(f.name));
    if (!hay.length) return fail('no files to search');
    for (const f of hay)
      for (const b of f.blocks)
        for (const t of p.terms) {
          if (ex.some((e) => e.file === f.name && e.at === b.at)) continue;
          if (found(b, t)) return fail(`"${t}" does appear at ${f.name}, ${b.at}`);
        }
    const where = hay.length === 1 ? hay[0].name : `all ${hay.length} files`;
    const what = p.terms.map((t) => `"${t}"`).join(', ');
    return pass(`searched ${where} for ${what}: ${ex.length ? 'nothing else found' : 'nothing found'}`);
  },
  // A cross-reference to a numbered part that the document does not have.
  'no-such-part': (p, q, ex, files) => {
    const f = files.find((x) => x.name === ex[0].file);
    const have = partsOf(f, p.kind);
    const other = p.kind !== 'section';
    if (!have.size && !(other && ex.every((e) => /\b(?:attach|annex|append)/i.test(e.quote))))
      return fail('the document has no such numbering');
    if (!p.parts?.length || p.parts.length !== ex.length) return fail('each missing part needs its own quote');
    for (const [i, part] of p.parts.entries()) {
      if (have.has(part.toUpperCase()) || (!other && (samePart(f, p.kind, part) || standsAlone(f, part))))
        return fail(`${p.kind} ${part} exists`);
      const at =
        other &&
        files.find(
          (x) =>
            partsOf(x, p.kind).has(part.toUpperCase()) ||
            new RegExp(`\\b${p.kind}[\\s_-]*${part.replace(/\./g, '\\.')}\\b`, 'i').test(x.name)
        );
      if (at) return fail(`${p.kind} ${part} is in ${at.name}`);
      if (
        !new RegExp(
          `${p.kind === 'section' ? '(?:sections?|clauses?)' : p.kind}\\s+${part.replace(/\./g, '\\.')}(?![\\d.]*\\d)`,
          'i'
        ).test(ex[i].quote)
      )
        return fail(`the quote does not mention ${p.kind} ${part}`);
    }
    if (!have.size) return pass(`no file here has a part headed ${p.parts.map((x) => `${p.kind} ${x}`).join(' or ')}`);
    const some = [...have].slice(0, 3).join(', ') + (have.size > 3 ? ` ... ${[...have].at(-1)}` : '');
    return pass(`${f.name} has ${p.kind} ${some}, but no ${p.parts.join(', ')}`);
  },
  // One term with two different definitions.
  'defined-twice': (p, q, ex) => {
    const [a, b] = ex.map((e) => squash(e.quote).split(`${squash(p.term)} means `)[1]);
    if (!a || !b) return fail('not two definitions');
    let same = 0;
    while (same < Math.min(a.length, b.length) && a[same] === b[same]) same++;
    return same < 0.6 * Math.min(a.length, b.length)
      ? pass(`"${p.term}" has two different definitions`)
      : fail('not two different definitions');
  },
  // One name in two spellings.
  'two-spellings': (p, q, ex) => {
    const [a, b] = p.names ?? [];
    const cut = (s) => squash(s.replace(/\./g, '')).split(' ');
    const x = cut(a ?? '');
    const y = cut(b ?? '');
    if (!a || !b || !ex[0].quote.includes(a) || !ex[1]?.quote.includes(b) || x.join() === y.join())
      return fail('not two spellings of one name');
    const d = distance(a.toLowerCase(), b.toLowerCase());
    const at = x.findIndex((w, i) => w !== y[i]);
    if (d >= 1 && d <= 2) return pass(`"${a}" and "${b}" differ by ${d} letter${d > 1 ? 's' : ''}`);
    if (
      x.length === y.length &&
      x.every((w, i) => i === at || w === y[i]) &&
      (x[at].startsWith(y[at]) || y[at].startsWith(x[at]))
    )
      return pass(`"${a}" and "${b}" differ in one word`);
    // The same words up to the legal form at the end.
    const form =
      /^(?:inc|incorporated|corp|corporation|llc|l l c|limited liability (?:company|partnership)|lp|l p|limited partnership|llp|(?:private |pvt |pty )?(?:ltd|limited)|plc|gmbh|ag|sa|nv|bv|na)$/;
    return at > 0 && form.test(x.slice(at).join(' ')) && form.test(y.slice(at).join(' '))
      ? pass(`the same name with "${x.slice(at).join(' ')}" and with "${y.slice(at).join(' ')}"`)
      : fail('not two spellings of one name');
  },
  // A quotation that differs from the passage it was taken from. exhibits: the draft, then the source.
  'altered-quote': (p, q, ex, files) => {
    const said = words(p.quote ?? '');
    const flat = (w) => ` ${w.map((x) => x.w).join(' ')} `;
    if (said.length < 5 || !ex[0].quote.includes(p.quote) || ex[0].file === ex[1]?.file)
      return fail('no quotation to check');
    if (files.some((f) => f.name !== ex[0].file && f.blocks.some((b) => flat(words(b.text)).includes(flat(said)))))
      return fail('the quotation is in the files, word for word');
    const { cost } = align(said, words(ex[1].quote));
    return cost > 0 && cost <= Math.max(1, said.length * 0.25)
      ? pass(`${many(cost, 'word')} of ${said.length} differ${cost === 1 ? 's' : ''} from the source`)
      : fail('the passage is not the source of this quotation');
  },
  // Facts about the file itself, such as tracked changes nobody accepted.
  'file-fact': (p, q, ex, files) => {
    const f = files.find((x) => x.name === p.file)?.facts ?? {};
    if (p.fact === 'tracked')
      return f.inserted + f.deleted > 0
        ? pass(`${many(f.inserted, 'insertion')} and ${many(f.deleted, 'deletion')} are still marked as changes`)
        : fail('no tracked changes');
    if (p.fact === 'hidden')
      return f.hidden?.length
        ? pass(`hidden: ${f.hidden.slice(0, 3).map((h) => `"${h.slice(0, 90)}"`).join(', ')}`)
        : fail('nothing is hidden');
    const pages = (list) => `page${list.length === 1 ? '' : 's'} ${list.slice(0, 40).join(', ')}${list.length > 40 ? ' and more' : ''}`;
    if (p.fact === 'unread')
      return f.unread?.length ? pass(`not read: ${pages(f.unread)}`) : fail('every page holds text');
    if (p.fact === 'partly')
      return f.partly?.length ? pass(`not read in full: ${pages(f.partly)}`) : fail('every page was read in full');
    if (p.fact === 'blank')
      return f.blank?.length
        ? pass(`no result stored: ${f.blank.slice(0, 5).join('; ')}${f.blank.length > 5 ? ' and more' : ''}`)
        : fail('every formula has its result');
    if (p.fact === 'missing')
      return f.missing > 0
        ? pass(`the file speaks of ${many(f.pages + f.missing, 'page')}, and ${f.pages} could be found`)
        : fail('no page is missing');
    if (p.fact === 'pictures')
      return f.pictures ? pass(`${many(f.pictures, 'large picture')} in the text`) : fail('no large pictures');
    return fail('unknown fact');
  },
  // Blanks that nobody filled in.
  blank: (p, q, ex) =>
    ex.every((e) => BLANK.test(e.quote)) ? pass(`${many(p.count, 'blank')} left open`) : fail('no blank in the quote'),
  // Two passages that say different things. The kernel can only confirm that both are really there and differ.
  'both-said': (p, q, ex) =>
    ex.length > 1 && new Set(ex.map((e) => squash(e.quote))).size > 1
      ? pass('both passages are in the files, word for word')
      : fail('needs two different passages'),
  // One passage with more than one reading. The kernel confirms the passage only.
  'said': (p, q, ex) => (ex.length ? pass('the passage is in the file, word for word') : fail('needs a passage'))
};

/**
 * How strong each kind of doubt can be. "proved" needs no assumption; "if" rests on a stated premise; "argued" is a
 * reading.
 */
export const GRADE = {
  'words-digits': 'proved',
  equation: 'proved',
  deadline: 'proved',
  'time-limit': 'if',
  'named-day': 'if',
  'altered-quote': 'proved',
  'defined-twice': 'proved',
  'file-fact': 'proved',
  blank: 'proved',
  'two-spellings': 'if',
  weekday: 'proved',
  'no-such-date': 'proved',
  'empty-range': 'proved',
  'over-whole': 'if',
  'broken-limit': 'if',
  'no-such-part': 'proved',
  formula: 'if',
  'same-quantity': 'if',
  'same-fact': 'if',
  'date-shift': 'if',
  'day-count': 'if',
  absent: 'if',
  'both-said': 'argued',
  said: 'argued'
};

/** The words of a passage, and once more with the parts of "co-operate" written as one. */
const squashed = once(({ text }) => {
  const joined = /-/.test(text) ? `${squash(text.replace(/(?<=\p{L})-(?=\p{L})/gu, ''))} ` : '';
  return ` ${squash(text)} ${joined}`;
});
/**
 * Whole words, any case, with or without hyphens. The last word may go on, so "indemnify" also finds "indemnifying".
 */
function found(block, term) {
  const t = squash(term);
  const tail = /\p{L}{5,}$/u.test(t) ? '' : ' ';
  return !!t && squashed(block).includes(` ${t}${tail}`);
}
/** Every block that mentions one of the terms. */
export const mentions = (files, terms) =>
  files.flatMap((f) => f.blocks.filter((b) => terms.some((t) => found(b, t))).map((b) => ({ file: f, block: b })));

// by file, and then by kind
const numbered = once(() => ({}));
const unpadded = once(() => ({}));
/** The numbered parts a document really has, such as its sections or exhibits. */
export function partsOf(file, kind) {
  return (
    numbered(file)[kind] ??= new Set(
      file.blocks.flatMap((b) => [...partLabels(b, kind), ...(kind === 'section' ? within(b.text) : [])])
    )
  );
}
/** "Section 7.1" and "Section 7.01" are the same place, however a drafter types it. */
export const samePart = (file, kind, part) => {
  const plain = (x) => x.split('.').map((n, i) => (i ? n.replace(/^0+(?=\d)/, '') : n)).join('.');
  const all = partsOf(file, kind);
  return all.has(part) ||
    (unpadded(file)[kind] ??= new Set([...all].map(plain))).has(plain(part));
};
/**
 * Section headings that stand inside a paragraph, as in "...of the invoice. 4.2 Invoicing. Unless agreed otherwise,
 * ...". A list of headings with no text under them is a table of contents.
 */
function within(text) {
  const inside = [...text.matchAll(/(?<=\S\s)(\d{1,3}(?:\.\d{1,3})+)\.?\s+["“'‘(]?(?=\p{Lu})/gu)].filter(
    (m) => !refers(text, m.index) && !listed(text, m.index + m[1].length)
  );
  // "[DELETED: Section 10.3 - Disclaimer] [ADDED: Section 10.5 - Warranties]"
  const marked = text.includes('[')
    ? [
        ...text.matchAll(
          /\[(?:added|inserted|deleted)\b[^\p{L}\p{N}]*(?:(?:section|clause)\s+)?(\d{1,3}(?:\.\d{1,3})*)\b/giu
        )
      ]
    : [];
  return [...inside, ...marked].flatMap((m) => {
    const p = m[1].split('.');
    return p.map((_, i) => p.slice(0, i + 1).join('.'));
  });
}
/**
 * True when the heading that starts here is an entry in a table of contents: the next number follows at once, or it
 * ends in a page number.
 */
function listed(text, from) {
  const rest = text.slice(from, from + 100);
  const next = [...rest.matchAll(/(?<![\d.$€£])\d{1,3}\.\d{1,3}(?!\s?%)/g)].find((m) =>
    !REFERS.test(rest.slice(0, m.index)));
  // a sentence: this section is only very short
  if (
    /\s(?:shall|means?|is|are|has|have|will|may|must|occurs?|fails?|terminates?)\b|[a-z\p{Lu}][.:]\s+["“(]?\p{Lu}\p{L}*(?:\s+\p{Lu}\p{L}*){0,3}\s+\p{Ll}/u.test(
      rest.slice(0, next?.index)
    )
  )
    return false;
  return next ? next.index < 90 : text.length - from < 90 && /\s\d{1,3}\W*$/.test(rest);
}
/**
 * True when the number at `at` ends a reference, as in "under Sections 4.1 and 4.2". The number of a page, "-27-", ends
 * a reference before it.
 */
const refers = (text, at) =>
  REFERS.test(text.slice(Math.max(0, at - 60), at).replace(/^.*\s[-\u2013]\s?\d{1,3}\s?[-\u2013](?=\s)/s, ''));
const REFERS =
  /(?:\b(?:sub-?)?(?:sections?|clauses?|articles?|paragraphs?|items?|exhibits?|schedules?|annex|appendix)|§)\s*(?:\d[\d.]*(?:\s?\([a-z0-9]{1,4}\))*\s*(?:,|and|or|to|through|&|[-\u2013])\s*)*$/i;
/**
 * True when the number of a section stands anywhere in the text other than in a reference to it, for example as a
 * heading this reader did not recognise.
 */
export function standsAlone(file, part) {
  const n = part.split('.').map((x, i) => (i && /^0?[1-9]$/.test(x) ? `0?${+x}` : x)).join('\\.');
  const top = !part.includes('.');
  // Both cases are written out, but the letter after the number must be a capital. "(?-i:" says that more shortly and
  // is too new for Node 22 and for older browsers.
  const word = ['section', 'clause', 'article']
    .map((w) => w.replace(/./g, (c) => `[${c}${c.toUpperCase()}]`))
    .join('|');
  const heading = new RegExp(`(?:^|[.:;\\]]\\s+)(?:${word})\\s+${n}(?!\\.?\\d)[.:\\s\u2013\u2014-]*["“(]?\\p{Lu}`, 'u');
  const find = new RegExp(
    `(?<![\\d.,$€£/-]|\\d\\s?[-\u2013]\\s?)${n}(?!\\d|[.,]\\d|\\s?%)${top ? '\\.?\\s+(?=["“(]?\\p{Lu})' : '(?=[.):\\]\\s\u2013\u2014-]{0,5}["“\'(\\[]*\\p{L})'}`,
    'gu'
  );
  // "SECTION 5.09." at the end of a paragraph, its title on the next line, and "... EARLY TERMINATION CLAUSE 7.01 The
  // Company may".
  const loud = new RegExp(
    `(?:[.:;\\]]\\s+(?:SECTION|CLAUSE|ARTICLE)\\s+${n}\\.?\\s*$|(?:SECTION|CLAUSE|ARTICLE)\\s+${n}\\.?\\s+(?:The|Any|Each|Every|If|All|No|In|This|Unless|Subject|Upon|Except|For|Neither|Either|During|When)\\s+(?=\\S*[a-z]))`,
    'u'
  );
  // "... of Affected Institutions Section 11.21. Notwithstanding ...": a reference has a small word before it, a
  // heading has not.
  const plain = new RegExp(
    `(?<!\\b(?:This|Such|See|Said|Under|In|With|To|And|Or|The|By|Per|Of|From)\\s+)(?<=(?:\\p{Lu}[\\p{L}'’]*|[-\u2013]\\s?\\d{1,3}\\s?[-\u2013](?:\\s+\\d{1,3})?)\\s+)(?:Section|Clause)\\s+${n}\\s*\\.\\s+["“(]?\\p{Lu}`,
    'u'
  );
  // "9.1. ** 9.2. **" are sections whose text was blacked out, and "7.11 UPDATED SCHEDULES 7.11.1 Buyer" begins the
  // first part of 7.11.
  const black = new RegExp(`(?<![\\d.])${n}\\.?\\s*\\[?\\*(?:\\s?\\*)+`, 'u');
  const up = part.split('.').slice(0, -1).join('\\.');
  const first =
    up.includes('.') &&
    new RegExp(
      `(?<![\\d.])(?<!(?:sections?|clauses?)\\s+)${up}\\.?\\s+\\p{Lu}[^.;\\d]{1,60}\\s${n}\\.?\\s+["“(]?\\p{Lu}`,
      'u'
    );
  return file.blocks.some(
    (b) =>
      heading.test(b.text) ||
      loud.test(b.text) ||
      plain.test(b.text) ||
      black.test(b.text) ||
      (first && first.test(b.text)) ||
      [...b.text.matchAll(find)].some(
        (m) => !refers(b.text, m.index) && (m.index === 0 || !listed(b.text, m.index + m[0].length))
      )
  );
}
function partLabels(b, kind) {
  // Marked-up drafts write headings as "[ADDED: ### Section 14.9 - Insurance".
  const t = `${b.label ? `${b.label} ` : ''}${b.text}`
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^((?:section|clause)\s+\d{1,3}\.)\s+(?=\d{1,2}\s*\.)/i, '$1')
    .replace(/^(?:added|deleted|inserted|new|revised|modified)\b[^\p{L}\p{N}]+/iu, '');
  if (kind === 'section') {
    const m = /^(?:(?:section|clause|sec\.|§)\s*)?(\d{1,3}(?:\.\d{1,3})*)(?=[.):\s\u2013\u2014-]|$)/i.exec(t);
    if (!m) return [];
    const p = m[1].split('.');
    return p.map((_, i) => p.slice(0, i + 1).join('.'));
  }
  const m = new RegExp(`^\\W*${kind}\\s+["“]?([A-Z]{1,2}(?:-\\d+)?|\\d{1,3}(?:\\.\\d+)*|[IVXLC]+)\\b`, 'i').exec(t);
  return m ? [m[1].toUpperCase()] : [];
}

/** Finds a quoted passage in the files. Only white space may differ. */
export function locate(files, e, places) {
  const f = files.find((x) => x.name === e.file);
  if (!f) return null;
  const want = e.quote.replace(/\s+/g, ' ').trim();
  if (!want) return null;
  const there = places?.get(f).get(e.at) ?? f.blocks.filter((b) => !e.at || b.at === e.at);
  return there.find((b) => b.text.replace(/\s+/g, ' ').includes(want)) ?? null;
}

/** The passages of a file by their place, so that a sum over 1,000 lines does not search the file 1,000 times. */
function byPlace(file) {
  const places = new Map();
  for (const b of file.blocks) places.has(b.at) ? places.get(b.at).push(b) : places.set(b.at, [b]);
  return places;
}

/** Checks one doubt against the source files. Returns { ok, why } or { ok, shown, grade }. */
export function verify(doubt, files) {
  const rule = Object.hasOwn(RULES, doubt.rule) && RULES[doubt.rule];
  if (!rule) return fail(`unknown rule ${doubt.rule}`);
  if (!doubt.exhibits?.length && !['file-fact', 'absent'].includes(doubt.rule)) return fail('no exhibits');
  if (!doubt.exhibits) doubt.exhibits = [];
  const places = doubt.exhibits.length > LONG ? new Map(files.map((f) => [f, byPlace(f)])) : undefined;
  const at = doubt.exhibits.map((e) => locate(files, e, places));
  for (const [i, e] of doubt.exhibits.entries())
    if (!at[i]) return fail(`this passage is not in ${e.file}${e.at ? `, ${e.at}` : ''}: "${e.quote.slice(0, 80)}"`);
  const q = {};
  for (const [name, r] of Object.entries(doubt.proof?.figures ?? {})) {
    const e = doubt.exhibits[r.exhibit];
    if (!e || !e.quote.includes(r.raw)) return fail(`"${r.raw}" is not in the quoted passage`);
    // Read the figure inside its passage where possible, so that "(1,250)" stays negative and "about $5 million" stays
    // rough.
    const inPlace = quantities(e.quote, { table: !!at[r.exhibit].cells }).filter((x) => x.raw.trim() === r.raw.trim());
    q[name] = (r.nth ? inPlace[r.nth] : inPlace[0]) ?? readQuantity(r.raw);
    if (!q[name]) return fail(`"${r.raw}" could not be read as a figure`);
    // "three years"
    if (!q[name].unit && q[name].kind === 'number') {
      const u = /^\W{0,3}(business |banking |trading |working |court )?(?:calendar |consecutive )?(day|week|month|year)s?\b/i.exec(
        e.quote.slice(e.quote.indexOf(r.raw) + r.raw.length)
      );
      if (u) {
        q[name].unit = u[2].toLowerCase();
        if (u[1]) q[name].working = true;
      }
    }
  }
  const need =
    {
      'words-digits': ['w', 'd'],
      'same-quantity': ['a', 'b'],
      'date-shift': ['from', 'to', 'period'],
      'day-count': ['from', 'to', 'n'],
      weekday: ['date'],
      'empty-range': ['min', 'max'],
      'broken-limit': ['value', 'limit']
    }[doubt.rule] ??
    [];
  if (need.some((n) => !q[n])) return fail(`the proof needs ${need.join(' and ')}`);
  const r = rule(doubt.proof ?? {}, q, doubt.exhibits, files);
  // other columns of the same total
  for (const x of (r.ok && doubt.others) || []) {
    const v = verify({ rule: doubt.rule, ...x, others: undefined }, files);
    if (!v.ok) return v;
  }
  return r.ok ? { ...r, grade: GRADE[doubt.rule] } : r;
}
