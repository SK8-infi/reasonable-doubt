// What does a draft do with the doubts in its sources? It can raise a doubt, repeat the doubtful thing as if it were
// settled, or say nothing.
import { words } from './align.js';
import { layOut, point } from './model/matter.js';
import { quantities, readQuantity, fromDay } from './quantity.js';
import { unwrap } from './equation.js';
import { WORDS, wordsToNumber } from './words.js';
import { namedDays } from './named-days.js';

const COMMON = new Set(
  `the and for that with this from are was were have has had not any all may shall will its his her their they them which
  who whom been being such than then there these those into upon under over other each only when where what does did done
  said says also more most must can could would should about above after before between both but per via`.split(/\s+/)
);
const terms = (s) => words(s).map((x) => x.w).filter((w) => w.length > 2 && !COMMON.has(w));

/** Ranks the passages of a draft by the uncommon words they share with a text. */
export function related(draft) {
  const list = draft.blocks.filter((b) => b.text.length > 20).map((b) => ({ b, t: new Set(terms(b.text)) }));
  const df = new Map();
  for (const x of list) for (const w of x.t) df.set(w, (df.get(w) ?? 0) + 1);
  return (text, n) => {
    const q = [...new Set(terms(text))].filter((w) => df.has(w));
    return list
      .map((x) => ({
        b: x.b,
        s: q.reduce((v, w) => v + (x.t.has(w) ? Math.log(1 + list.length / df.get(w)) : 0), 0) / Math.sqrt(8 + x.t.size)
      }))
      .filter((x) => x.s > 0)
      .sort((x, y) => y.s - x.s)
      .slice(0, n)
      .map((x) => x.b);
  };
}
const describe = (d) => `${d.title} ${d.exhibits.map((e) => e.quote).join(' ').slice(0, 1500)}`;
// Words that say figures do not fit together, and words that only might mean it.
const FAULT =
  /\b(?:(?:do(?:es)?|did|can|could) not|cannot|(?:ca|do|does|did)n['\u2019]t) (?:add|sum|foot|tie|match|reconcile|agree|equal|total|satisfy|fit|work out)\b|\b(?:arithmetic(?:al)?|mathematical|computational|calculation|summation|footing|addition|clerical|typographical|scrivener\S*|drafting|internal) (?:errors?|mistakes?|discrepanc\w+|inconsistenc\w+|anomal\w+|inaccurac\w+|issues?)\b|\b(?:overstat|understat|miscalculat|misstat|mis-?sum|over-?count|double-?count)\w*|\bincorrect(?:ly)?\b|\bwrong(?:ly)?\b|\bshould (?:be|read|total|equal|have been)\b(?=\W+(?:\w+\W+){0,3}?(?:[$€£]?\d|(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day\b|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d))|\b(?:raw|actual|true|correct|recomputed) (?:arithmetic(?:al)? )?(?:sum|total|figure|date)\b|\bunreconciled\b|\bdoes not exist\b|\b(?:impossible|corrupt|corrupted|non-?existent)\b|\b(?:pending|awaiting|subject to|until) (?:\w+ ){0,3}(?:reconciliation|reconciled|verification|verified|correction|corrected|clarification)\b/i;
const DOUBTFUL = new RegExp(
  `${FAULT.source}|\\b(?:inconsisten\\w*|discrepan\\w*|conflict\\w*|contradict\\w*|mismatch\\w*|differ(?:s|ent|ence)?|errors?|errone\\w*|typo\\w*|mistak\\w*|ambigu\\w*|unclear|varian\\w+|versus|whereas|cannot both|which (?:figure|number|date|one)|gap|shortfall|unresolved|questionable|anomal\\w*)\\b`,
  'i'
);
// "The lines give a gain of $5.0M, but it states $12.3M": the words right before a figure can cast doubt on it.
const DESPITE =
  /\b(?:but|yet|however|although|though|whereas)\b[^.;]{0,40}\b(?:states?|stated|says?|said|shows?|showed|reports?|reported|lists?|listed|gives?|gave|claims?|claimed|prints?|printed|displays?|displayed)\b[^.;\d]{0,20}$/i;
// Words that set a figure worked out anew beside the one that was printed.
const REWORKED =
  /\bactual(?:ly)?\b|\bre-?(?:add|sum|comput|calculat|total)\w*|\b(?:calculated|computed|summed) (?:sub)?(?:total|sum|figure|amount)s?\b|\b(?:stated|printed|displayed|reported|listed|shown) (?:(?:grand|sub)[- ]?)?(?:total|sum|figure|amount)s?\b|\b(?:below|above|short of|(?:less|more|higher|lower) than|exceeds?) (?:its |the |their |that )?(?:own )?(?:stated|printed|displayed|reported|listed|shown)\b/i;
const CONTRAST =
  /\b(?:versus|vs|whereas|while|but|although|however|yet|rather than|instead of|not|against|compared (?:to|with)|though|whereas|instead|in digits|in words)\b|\u2192|->|\u2260/i;

// "$152,800 calculated": a figure that the memo worked out itself.
const WORKED = [
  /\b(?:re-?)?(?:calculated|computed|added|summed)(?: (?:as|at|to|is|gives|equals|total|sum))?\W{0,4}$/i,
  /^\W{0,4}(?:as |when )?(?:re-?)?(?:calculated|computed|added|summed)\b/i
];
// The headings of a table that sets the printed figures beside figures worked out from the lines.
const PRINTED =
  /\b(?:stated|printed|displayed|reported|shown|listed|headline|claimed|recorded|per \w+|as (?:filed|given))\b/i;
const FROM_LINES =
  /\b(?:re-?(?:add|sum|comput|calculat|total|foot)\w*|sum(?:s|med)?|calculated|computed|added|actual|correct(?:ed)?|details?|(?:line|row|entr)\w*|difference|variance|gap)\b/i;
/** "add up to $185,000,000": the memo itself vouches for the figure. */
const VOUCHED = /\b(?:add(?:s|ed|ing)?(?: up)? to|sums? to|totall?(?:s|ed|ing)?|equals?|=)\W{0,4}$/i;
/** "the lines add to $36,890,000, not $36,023,000": the memo turns the figure down. */
const DENIED = /\b(?:not|rather than|instead of)\W{0,4}$/i;
/** A round difference such as $1,000 counts only when the memo calls it one. */
const CALLED = [
  /(?:\b(?:by|off|short(?:fall)?|(?:gap|difference|discrepancy|variance|excess|error|overage) (?:of|is|:))|[=+\u2212(-])\W{0,4}(?:about |approximately )?$/i,
  /^\W{0,4}(?:\w+\W+){0,2}?(?:difference|discrepanc\w+|variance|gap|short\w*|more|less|higher|lower|over|under|above|below|greater|unexplained|errors?|mismatch|excess|overstat\w*|understat\w*)\b/i
];
/** The text without the stars of Markdown, at the same length. */
const bare = (t) => t.replace(/[*_]/g, ' ');

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';

/** "14 July 2025 minus 3 business days is 9 July 2025; 11 July 2025 is 3 days before 14 July 2025" */
const LIMIT =
  /^(?<from>.+?) (?:minus|plus) (?<n>\d+) (?<k>business )?(?<u>day|week|month|year)s? is (?<right>.+?); (?<to>.+?) is (?<days>\d+) days? (?:before|after) /;
const COUNTED = new RegExp(
  `(?<![\\d.,$])(?<n>\\d{1,3}|${WORDS})(?:\\s*\\(\\s*(?<n2>\\d{1,3})\\s*\\))?[\\s-]+(?<k>(?:business|court|working|trading|banking)\\s+)?(?:(?:calendar|full|clear)\\s+)?(?<u>day|week|month|year)s?\\b`,
  'giu'
);
const TOO_SHORT =
  /(?<!\b(?:no|not)\s)\b(?:less|fewer) than\b|\bshort(?:ened|fall|er| of| notice)\b|\b(?:insufficient|untimely|noncompliant|non-compliant|miscount\w*)\b|\b(?:fail\w*|(?:do(?:es)?|did|would|will) not|cannot) (?:to )?(?:satisf\w*|meet|comply|give|provide|allow|amount)\b/i;

/** The figure or date a doubt is about, and what it ought to be. */
function sides(d) {
  const read = (t) => quantities(t ?? '').at(0);
  const f = d.proof?.figures ?? {};
  const shown = [d.shown, d.title].find((x) => x?.includes(', not ')) ?? d.shown ?? '';
  const cut = shown.lastIndexOf(', not ');
  if (d.rule === 'words-digits') {
    const [w, n] = shown.split('; digits: ');
    return { stated: [read(w.replace('words: ', '')), read(n)] };
  }
  if (d.rule === 'same-quantity') return { stated: [readQuantity(f.a.raw), readQuantity(f.b.raw)] };
  if (d.rule === 'weekday') return { stated: [readQuantity(f.date.raw)], word: d.proof.weekday };
  if (d.rule === 'no-such-date') return { text: d.proof.date };
  if (d.rule === 'broken-limit') return { stated: [readQuantity(f.value.raw)], right: readQuantity(f.limit.raw) };
  if (d.rule === 'over-whole') {
    const shares = Object.values(f).map((x) => readQuantity(x.raw));
    return { stated: shares, right: read(shown.slice(shown.lastIndexOf(' = ') + 3)) };
  }
  if (cut < 0) return {};
  const before = shown.slice(0, cut);
  const from = Math.max(before.lastIndexOf(' = '), before.lastIndexOf(' is '));
  return { stated: [read(shown.slice(cut + 6))], right: read(before.slice(from + 3).replace(/^about /, '')) };
}
const alike = (a, b) => a === b || [a, b].every((k) => k === 'money' || k === 'number');
/** A table may count in thousands or millions: 1,050 stands for $1,050,000, and 47.30 or 39.0 for so many millions. */
const units = (x) => {
  if (Math.abs(x.value) >= 100) return [1, 1e3, 1e6];
  return Number.isInteger(x.value) && !/\.\d$/.test(x.raw ?? '') ? [1] : [1, 1e6];
};
/**
 * The same figure, however it is written: "$1,050,000.00", "$1.05 million", or 1,050 in a table of thousands. A rounded
 * one must not cover the other figure as well.
 */
const same = (q, x, other) =>
  alike(q.kind, x.kind) &&
  (
    q.kind === 'date'
      ? q.value === x.value
      : units(x).some((k) => {
          const v = x.value * k;
          const o = other && other.value * k;
          const [lo, hi] = q.rough ? near(q.value) : [q.lo, q.hi];
          return Math.abs(q.value - v) <= 1e-9 * Math.abs(v) ||
            (lo <= v && v <= hi && hi - lo <= 0.012 * Math.abs(v) && !(other && lo <= o && o <= hi));
        })
  );
const exact = (q, x) => units(x).some((k) => Math.abs(q.value - x.value * k) <= 1e-9 * Math.abs(x.value * k));
/** The exact difference, also as "-920" in a column of differences. */
const apart = (q, x, gap) =>
  alike(q.kind, x.kind) &&
  units(x).some((k) => Math.abs(Math.abs(q.value) - gap * k) <= 1e-6 * gap * k);
/** What "about 11,400" may stand for: anything that rounds to it, and not all that is close to it. */
const near = (v) => {
  let u = 1;
  const n = Math.round(Math.abs(v));
  if (Math.abs(n - Math.abs(v)) > 1e-9 * n) return [v, v];
  while (n && n % (u * 10) === 0) u *= 10;
  return [v - u / 2, v + u / 2];
};
/** Few other things in a file have this figure. "30 days" and "2,000" turn up everywhere. */
const rare = (x) => {
  const n = String(Math.abs(x.value)).replace(/\D/g, '').replace(/^0+|0+$/g, '').length;
  return x.kind !== 'date' && (n >= 4 || (n === 3 && Math.abs(x.value) >= 1e4));
};

/** Memos drop the year: "the March 21 filing". Such a date counts for the one it can stand for. */
const YEARLESS = new RegExp(
  `\\b(?:(?<m1>${MONTH})[a-z]*\\.? (?<d1>\\d{1,2})(?:st|nd|rd|th)?|(?<d2>\\d{1,2})(?:st|nd|rd|th)? (?<m2>${MONTH})[a-z]*)\\b(?!,? ?\\d{4}| ?[-\u2013]\\d)`,
  'g'
);
const yearless = (text) =>
  [...text.matchAll(YEARLESS)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    d: +(m.groups.d1 ?? m.groups.d2),
    m: MONTH.split('|').indexOf(m.groups.m1 ?? m.groups.m2) + 1
  }));

/** The same day, when one of the two has no year or is a weekday only. */
const sameDay = (x, y) => {
  if (y.kind === 'weekday') return x.weekday === y.weekday;
  const [a, b] = [x, y].map((z) => (z.value === undefined ? z : fromDay(z.value)));
  return x.kind === 'date' && a.m === b.m && a.d === b.d;
};

/**
 * Without AI: follows the doubtful figures into the draft. Small numbers and dates count only in passages about the
 * same subject.
 */
export function follow(draft, doubts) {
  const find = related(draft);
  const figures = new Map(
    draft.blocks.map((b) => [b, quantities(unwrap(b.text), { table: !!b.cells || / \| /.test(b.text) })])
  );
  const short = new Map(draft.blocks.map((b) => [b, yearless(b.text)]));
  /** All figures of a passage, and its dates without a year read as one of the dates we look for. */
  const read = (b, wanted) => {
    const extra = wanted.filter((x) => x?.kind === 'date').flatMap((x) => {
      const { m, d } = fromDay(x.value);
      return short
        .get(b)
        .filter((y) => y.m === m && y.d === d)
        .map((y) => ({ ...y, kind: 'date', value: x.value, lo: x.value, hi: x.value }));
    });
    return extra.length ? [...figures.get(b), ...extra] : figures.get(b);
  };
  return doubts.flatMap((d) => {
    // A total that is off in several columns counts once, by the column the draft uses.
    const all = [d, ...(d.others ?? []).map((x) => ({ ...d, ...x }))].flatMap((x) => one(x, d));
    const used = all.filter((x) => x.verdict !== 'silent');
    return used.length
      ? used
          .filter((x) => x.verdict !== 'repeated' || !x.common || !used.some((y) => y.verdict === 'raised'))
          .map(({ common, ...x }) => x)
      : all.slice(0, 1).map(({ common, ...x }) => x);
  });
  /**
   * In a table the right figure may stand under or over the wrong one: "Re-added rows | $37,105,000" and "Printed total
   * | $36,023,000".
   */
  function stacked(b, at, second, x) {
    if (!b.cells || b.table === undefined) return false;
    const column = (r) => {
      let from = 0;
      return r.cells.map((c) => {
        const i = r.text.indexOf(c.text, from);
        from = i < 0 ? from : i + c.text.length;
        return [i, from];
      });
    };
    const k = column(b).findIndex(([i, j]) => i >= 0 && i <= at && at < j);
    const i = draft.blocks.indexOf(b);
    const right = (c) =>
      quantities(c.text, { table: true }).some((q) => second.some((y) => same(q, y, x) && exact(q, y)));
    if (k >= 0 && b.cells.some((c, n) => n !== k && right(c))) {
      const head = draft.blocks.find((r) => r.table === b.table && r.cells);
      if (head && head !== b && PRINTED.test(head.text) && FROM_LINES.test(head.text)) return true;
    }
    return k >= 0 &&
      draft.blocks
        .slice(Math.max(0, i - 6), i + 7)
        .some(
          (r) =>
            r !== b &&
            r.table === b.table &&
            r.cells?.[k] &&
            right(r.cells[k]) &&
            (
              (
                Math.abs(draft.blocks.indexOf(r) - i) <= 3 &&
                [r, b].some((z) => REWORKED.test(z.text) || DOUBTFUL.test(z.text))
              ) ||
              (PRINTED.test(b.cells[0].text) && FROM_LINES.test(r.cells[0].text))
            )
        );
  }
  /** A list may give each figure its own line: "Sum = $566,500", "The memo states $520,000", "Discrepancy: $46,500". */
  function beside(b, second, x) {
    if (b.table !== undefined || !second.some(rare)) return false;
    const i = draft.blocks.indexOf(b);
    const near = draft.blocks.slice(Math.max(0, i - 2), i + 3).filter((r) => r.table === undefined);
    return near.some((r) => DOUBTFUL.test(r.text)) &&
      near.some(
        (r) => r !== b && figures.get(r).some((q) => second.some((y) => rare(y) && same(q, y, x) && exact(q, y)))
      );
  }
  /** A time limit that was not kept: does the draft name both dates, and does it count for itself? */
  function limit(d, { from, to, right, n, k, u, days }) {
    const [a, b, c] = [from, to, right].map((t) => namedDays(t)[0]);
    const seen = [];
    for (const x of draft.blocks) {
      const q = read(x, [a, b, c]);
      const at = (y) =>
        y.value === undefined
          ? namedDays(x.text).filter((z) => sameDay(z, y))
          : q.filter((z) => z.kind === 'date' && z.value === y.value);
      // "150 days after the Petition Date": the memo may name the day and leave out its date
      const name = d.proof.name && x.text.indexOf(d.proof.name);
      const starts = name >= 0 ? [...at(a), { start: name, end: name + d.proof.name.length }] : at(a);
      for (const s of starts)
        for (const e of at(b)) {
          if (Math.abs(s.start - e.start) > 250) continue;
          const start = Math.max(0, Math.min(s.start, e.start) - 160);
          const around = bare(x.text.slice(start, Math.max(s.end, e.end) + 160));
          const told = [...around.matchAll(COUNTED)].map(({ groups: g }) => ({
            n: +(g.n2 ?? (/^\d/.test(g.n) ? g.n : wordsToNumber(g.n))),
            k: !!g.k,
            u: g.u.toLowerCase()
          }));
          const other = told.some((t) => t.u === u && t.n !== +n && (k ? t.k && t.n < +n : Math.abs(t.n - days) <= 1));
          const corrected = at(c).some((z) => Math.abs(z.start - e.start) < 250);
          seen.push({
            verdict: other || corrected || TOO_SHORT.test(around)
              ? 'raised'
              : told.some((t) => t.n === +n && t.u === u && t.k === !!k)
                ? 'repeated'
                : 'silent',
            b: x,
            at: e.start
          });
        }
    }
    const hit = ['raised', 'repeated'].map((v) => seen.find((s) => s.verdict === v)).find(Boolean);
    return [
      {
        id: d.id,
        title: d.title,
        verdict: hit?.verdict ?? 'silent',
        ...(hit && { quote: clip(hit.b.text, hit.at), at: hit.b.at }),
        common: false
      }
    ];
  }
  function one(d, whole) {
    const lim = ['time-limit', 'named-day', 'deadline'].includes(d.rule) && LIMIT.exec(d.proof?.working ?? '')?.groups;
    if (lim) {
      // a weekday, or a day without its year, means nothing on its own: the memo has to name both days
      const full = [lim.from, lim.to].every((t) => namedDays(t)[0].value !== undefined);
      const kept = (d.rule !== 'deadline' || !full) && limit(d, lim);
      if (kept && (d.rule === 'time-limit' || !full || kept[0].verdict !== 'silent')) return kept;
    }
    const { stated = [], right, word, text } = sides(d);
    const list = stated.filter(Boolean);
    const close = new Set(find(describe(whole), 25));
    const out = (verdict, h) => [
      {
        id: d.id,
        title: d.title,
        verdict,
        ...(h && { quote: clip(h.b.text, h.at), at: h.b.at }),
        common: !list.some(rare)
      }
    ];
    if (text) {
      const b = draft.blocks.find((x) => x.text.toLowerCase().includes(text.toLowerCase()));
      return out(
        !b ? 'silent' : FAULT.test(b.text) ? 'raised' : 'repeated',
        b && { b, at: b.text.toLowerCase().indexOf(text.toLowerCase()) }
      );
    }
    if (!list.length) return [];
    if (word) { // "The first Friday, April 18, 2021, was a Sunday"
      const real = DAYS[fromDay(list[0].value).w];
      const told = new RegExp(
        `\\b(?:was|is|falls?|fell|being|actually|really)\\s+(?:on\\s+|a\\s+)*${real}\\b(?!,?\\s+(?:\\d|the\\s+\\d|${MONTH}))|\\b${real}\\b[^.;]{0,12}\\b(?:not|rather than|instead of)\\b`,
        'i'
      );
      for (const b of draft.blocks)
        for (const q of read(b, list))
          if (
            same(q, list[0]) &&
            told.test(bare(b.text.slice(Math.max(0, q.start - 90), q.end + 90)).replace(/ {2,}/g, ' '))
          )
            return out('raised', { b, at: q.start });
    }
    // A passage that also has three lines of the sum speaks of this very total, however small the figures are.
    const lines =
      [d.shown, d.title]
        .find((s) => s?.includes(' + '))
        ?.split(' = ')[0].split(' + ')
        .flatMap((s) => quantities(s).slice(0, 1)) ??
      [];
    const withLines = (b, q, x) =>
      lines.length > 2 &&
      units(x).some((k) => {
        const is = (z, v) => Math.abs(z.value - v * k) <= 1e-9 * Math.abs(v * k);
        const beside = figures.get(b).filter((z) => z !== q && Math.abs(z.start - q.start) < 400);
        return is(q, x.value) && lines.filter((l) => l.value && beside.some((z) => is(z, l.value))).length > 2;
      });
    const other = right ?? list[1];
    const gap = other && list[0].kind !== 'date' ? Math.abs(list[0].value - other.value) : 0;
    const hits = [];
    for (const b of draft.blocks)
      for (const x of list)
        for (const q of read(b, [x])) {
          if (
            !same(q, x, list.find((y) => y !== x) ?? right) ||
            (!close.has(b) && (!rare(x) || !exact(q, x)) && !withLines(b, q, x)) ||
            (word && !new RegExp(`\\b${word}\\b[^.;]{0,14}$`, 'i').test(b.text.slice(0, q.start)))
          )
            continue;
          hits.push({ b, x, at: q.start });
        }
    // It raises the doubt when it sets the right figure or the difference beside the wrong one. Words of doubt alone
    // may be about something else.
    let unsure;
    const raised = hits.find((h) => {
      const { b, x, at } = h;
      const around = b.text.slice(Math.max(0, at - 250), at + 250);
      const second = [right, ...list].filter((y) => y && y !== x);
      const here = read(b, second).filter((q) => q.start !== at && Math.abs(q.start - at) < 250);
      const o = here.find((q) => second.some((y) => same(q, y, x)));
      const between = o && b.text.slice(Math.min(o.end, at), Math.max(o.start, at));
      const warned = FAULT.test(b.text.slice(Math.max(0, at - 160), at + 160));
      if (
        o &&
        (
          DOUBTFUL.test(around) ||
          REWORKED.test(around) ||
          (between.length < (rare(x) ? 160 : x.kind === 'percent' ? 40 : 0) && CONTRAST.test(between))
        )
      )
        return true;
      // "ten business days before April 1 was March 18"
      if (o && x.kind === 'date' && right && /\bdays?\b/i.test(b.text.slice(Math.max(0, o.start - 120), o.end + 120)))
        return true;
      if ((rare(x) || close.has(b)) && stacked(b, at, second, x)) return true;
      if (
        rare(x) &&
        figures.get(b).some((q) => q.start < at && at - q.start < 160) &&
        DESPITE.test(b.text.slice(Math.max(0, at - 90), at))
      )
        return true;
      if (
        o &&
        WORKED.some((w, n) =>
          w.test(bare(n ? b.text.slice(o.end, o.end + 30) : b.text.slice(Math.max(0, o.start - 30), o.start))))
      )
        return true;
      if ((rare(x) || close.has(b)) && beside(b, second, x)) return true;
      if (
        rare(x) &&
        figures.get(b).some((q) => q.start < at && at - q.start < 120 && alike(q.kind, x.kind) && !same(q, x)) &&
        DENIED.test(bare(b.text.slice(Math.max(0, at - 20), at)))
      )
        return true;
      if (
        gap &&
        DOUBTFUL.test(around) &&
        here.some(
          (q) =>
            apart(q, x, gap) &&
            (
              rare({ kind: x.kind, value: gap }) ||
              CALLED.some((w, n) =>
                w.test(bare(n ? b.text.slice(q.end, q.end + 40) : b.text.slice(Math.max(0, q.start - 40), q.start))))
            )
        ) &&
        !(right && VOUCHED.test(bare(b.text.slice(Math.max(0, at - 30), at))))
      )
        return true;
      if (warned && (x.kind === 'date' || !right)) return true;
      if (warned) unsure ??= h;
      return false;
    });
    const plain = hits.filter((h) => h !== unsure);
    // Some memos never name the wrong figure: "The lines total $3,740,800. The header exceeds them by $2,000."
    const beyond =
      !raised &&
      right &&
      gap &&
      rare(right) &&
      draft.blocks.map((b) => {
        const f = figures.get(b);
        const q = f.find((x) => same(x, right) && exact(x, right));
        return q && f.some((x) => Math.abs(x.start - q.start) < 250 && apart(x, right, gap))
          ? { b, at: q.start }
          : null;
      }).find(Boolean);
    if (beyond) return out('raised', beyond);
    return raised
      ? out('raised', raised)
      : plain.length
        ? out('repeated', plain.find((h) => close.has(h.b)) ?? plain[0])
        : unsure
          ? out('unsure', unsure)
          : out('silent');
  }
}
/** The words of the draft around one place, cut between words. */
export function clip(t, i) {
  let a = Math.max(0, i - 110);
  let b = Math.min(t.length, a + 260);
  if (a) {
    const gap = t.indexOf(' ', a) + 1;
    if (gap && gap <= i) a = gap;
  }
  if (b < t.length) {
    const gap = t.lastIndexOf(' ', b);
    if (gap > i) b = gap;
  }
  return `${a ? '...' : ''}${t.slice(a, b).trim()}${b < t.length ? '...' : ''}`;
}

/** One doubt for the model, with the passages of the draft that come closest to it. */
function problemOf(d, i, passages) {
  const sources = d.exhibits.slice(0, 4).map((e) => `"${e.quote.slice(0, 400)}" (${e.file})`);
  return [
    `PROBLEM ${i + 1}: ${d.title}`,
    ...(d.shown && d.grade !== 'argued' ? [`  Checked: ${d.shown}`] : []),
    `  In the sources: ${sources.join(' / ')}`,
    '  Passages of the draft closest to it:',
    ...(passages.length ? passages.map((b) => `    - ${b.text.slice(0, 900)}`) : ['    (none)'])
  ].join('\n');
}

/** With a model: it reads the related passages and answers with a quotation, which must stand in the draft. */
export async function followWith(draft, doubts, ask, { batch = 5, onStep } = {}) {
  const find = related(draft);
  const home = layOut([draft]);
  const out = [];
  const asked = (...a) =>
    ask(...a).catch((e) => {
      onStep?.('draft', 0, e);
      return '';
    });
  await Promise.all(
    Array.from({ length: Math.ceil(doubts.length / batch) }, async (_, k) => {
      const group = doubts.slice(k * batch, (k + 1) * batch);
      const prompt = `Problems were found in some source documents. A draft was written from those documents. For each problem, say what the draft does with it, going only by the passages shown.

${group.map((d, i) => problemOf(d, i, find(describe(d), 7))).join('\n\n')}

=====

Write one line per problem, in one of these forms, with the quotation copied letter for letter from the draft, 6 to 40 words:
1 | REPEATED | "words of the draft that state or rely on the wrong, contradictory or unclear thing as settled fact, without a warning"
2 | RAISED | "words of the draft that point out this same problem, at least in part"
3 | TOUCHED | "words that discuss the subject but neither rely on the wrong thing nor point out the problem"
4 | SILENT
The number is the number of the problem. Write only these lines.`;
      const answer = await asked(prompt, { step: 'draft' });
      // some models write "1" on every line
      const rows = answer
        .split('\n')
        .map((l) => l.replace(/^\W*(?:PROBLEM\s*)?/i, '').split(/\s*\|\s*/))
        .filter(([n, v]) => /^\d+/.test(n) && /REPEATED|RAISED|TOUCHED|SILENT/i.test(v ?? ''));
      const counted = rows.length === group.length && new Set(rows.map(([n]) => n)).size < rows.length;
      for (const [i, [n, verdict, ...rest]] of rows.entries()) {
        const d = group[counted ? i : parseInt(n, 10) - 1];
        const v = /REPEATED|RAISED|TOUCHED|SILENT/i.exec(verdict)?.[0].toLowerCase();
        if (!d || !v || out.some((x) => x.id === d.id)) continue;
        const e = v !== 'silent' && point(home, 0, rest.join(' '));
        out.push({
          id: d.id,
          title: d.title,
          verdict: v === 'silent' || !e ? (v === 'silent' ? v : 'unsure') : v,
          ...(e && { quote: e.quote, at: e.at })
        });
      }
    })
  );
  // a doubt that the model passed over is followed without it
  const plain = follow(draft, doubts.filter((d) => !out.some((x) => x.id === d.id)));
  return [...out, ...plain].sort(
    (a, b) => doubts.findIndex((d) => d.id === a.id) - doubts.findIndex((d) => d.id === b.id)
  );
}
