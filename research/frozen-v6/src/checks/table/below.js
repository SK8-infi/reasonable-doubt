// "Total Vehicles and Boats (Net Equity): $141,700", typed as a line of its own right below the table that it adds up,
// or "Subtotal: | $9,340.00", the first line of a small table of totals. Such a line is read as the last row of the
// table above it. Everything else is left to the checks for totals.
import { quantities, show } from '../../quantity.js';
import { range, letter, plainHeading, readTable, said, slipped, proposal, AMOUNT } from './read.js';

const NAME = /\b(?:sub-?\s?)?totals?\b/i;
// "Total number of claims" and "Total term" count something else than the amounts of the table
const OTHER =
  /\b(?:number|count|term|average|avg|mean|rate|ratio|percent\w*|maximum|minimum|cap|limit|budget\w*|estimat\w*|approx\w*|per|exceed\w*|remaining|outstanding|available|after|before|net\s+of|excl\w*|less|plus)\b/i;
// a small table that begins with nothing but this belongs to the one above it
const PLAIN = /^\W*(?:sub-?\s?totals?|totals?(?:\s+(?:due|amounts?|fees?|charges?|price|cost|payable))?)\W*$/i;
// "Total lost revenue across the three vessels is therefore assessed at USD 29.8 million."
const SENTENCE =
  /^(?:\d{1,3}[.)]\s+)?(?:The\s+)?(?<name>[Tt]otal(?:\s+[\w'\u2019-]+){1,12}?)\s+(?:is|are|was|were|comes?\s+to|amounts?\s+to|equals?)\s+(?:therefore\s+|thus\s+|accordingly\s+)?(?:(?:assessed|calculated|computed|valued|quantified)\s+)?(?:at|as|to\s+be|of)?\s*(?:US|USD|EUR|GBP)?\s*$/;
const LONGEST = 140;
const BARE = /^\W*\d[\d,. ]*\W*$/; // "Row 8" is no number of things
const CLOSE = 0.1; // a slip leaves a small gap
const words = (s) =>
  new Set(
    (s.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(
      (w) => !/^(?:totals?|subtotals?|amounts?|values?|average|this|that|with|from|under|above|below|table)$/.test(w)
    )
  );

/**
 * The column that the line adds up: the only one with amounts, the one it names, the one headed "Amount", or the only
 * one that comes close.
 */
function columnOf(t, label, { kind, value }) {
  const cols = range(1, t.width).filter(
    (c) =>
      c !== t.counter &&
      !t.statistic[c] &&
      t.grid.filter((g, r) => g[c]?.value && g[c].kind === kind && (kind === 'money' || BARE.test(t.textAt(r, c))))
        .length > 1
  );
  if (cols.length < 2) return cols[0];
  const mine = words(label);
  const shared = cols.map((c) => [...words(t.textAt(0, c))].filter((w) => mine.has(w)).length);
  const most = Math.max(...shared);
  const named = most ? cols.filter((_, i) => shared[i] === most) : [];
  if (named.length === 1) return named[0];
  const amounts = cols.filter((c) => AMOUNT.test(plainHeading(t.textAt(0, c))));
  if (amounts.length === 1) return amounts[0];
  const near = cols.filter((c) => {
    const sum = t.grid.reduce((s, g) => s + (g[c]?.kind === kind ? g[c].value : 0), 0);
    return Math.abs(sum - value) <= CLOSE * Math.abs(value);
  });
  return near.length === 1 ? near[0] : undefined;
}

/** The name and the one figure of a line, or null. */
function lineOf(b) {
  if (!b) return null;
  if (b.cells) {
    const all = quantities(b.text, { table: true });
    const label = b.cells.find((x) => /\p{L}/u.test(x.text))?.text ?? '';
    return b.cells.length < 4 && all.length === 1 && PLAIN.test(label) ? { label: label.trim(), q: all[0] } : null;
  }
  // the first sentence of a paragraph about the table, without the number of the paragraph
  const start = /^\d{1,3}[.)]\s+/.exec(b.text)?.[0].length ?? 0;
  const first = /^(?:\d{1,3}[.)]\s+)?[^.;]*(?:\.\d[^.;]*)*[.;](?=\s)/.exec(b.text)?.[0] ?? b.text;
  if (first.length > 2 * LONGEST) return null;
  const all = quantities(first, { table: true }).filter((q) => q.start >= start);
  if (all.length !== 1) return null;
  const [q] = all;
  const before = b.text.slice(0, q.start);
  const said = SENTENCE.exec(before);
  const ends = /^\W*(?:$|[.,;](?:\s|$))/.test(b.text.slice(q.end));
  if (said && ends) return { label: said.groups.name, q, sentence: true };
  if (b.text.length > LONGEST || /[\p{L}\d]/u.test(b.text.slice(q.end))) return null;
  // any other sentence is not the last line of a table
  const label = before.replace(/[\s*_:=\u2010-\u2015-]+$/, '').trim();
  return /[:=\u2010-\u2015-]\W*$/.test(before) || /\btotals?\W*$/i.test(label) ? { label, q } : null;
}

/** The line below a table that gives its total, as one more row, or nothing. */
export function lineBelow(file, rows) {
  const b = file.blocks[file.blocks.indexOf(rows.at(-1)) + 1];
  const line = lineOf(b);
  if (!line) return null;
  const { label, q } = line;
  if (!['money', 'number'].includes(q.kind) || (q.rough && !line.sentence) || !q.value) return null;
  if (!NAME.test(label) || OTHER.test(label) || /[.;?!]\s/.test(label)) return null;
  const t = readTable(file, rows);
  const c = columnOf(t, label, q);
  if (!c || range(rows.length - 2, rows.length).some((r) => r > 0 && t.grid[r][c] && t.isTotal(r, c))) return null;
  const cells = range(0, t.width).map((k) => ({ text: k === 0 ? label : k === c ? q.raw.trim() : '' }));
  return { ...b, cells, table: rows[0].table, row: (rows.at(-1).row ?? rows.length) + 1 };
}

const AVERAGE = /^\W*(?:the\s+)?(?:\d-year\s+)?(?:simple\s+)?(?:average|mean)\b/i;
// "75th Percentile", "Median": the rows of a survey, and no lines that an average is made of
const SURVEY = /\b(?:percentiles?|pctl|quartiles?|median|min(?:imum)?|max(?:imum)?|high|low|range|std|deviation)\b/i;
const WEIGHED =
  /\b(?:weight\w*|median|geometric|annualized|compound\w*|rolling|moving|life|age|rate|excl\w*|adjusted|approx\w*)\b/i;
const TO = '\\s*(?:[\\u2010-\\u2015-]|to|through)\\s*';
const FROM_TO = new RegExp(`\\b((?:19|20)\\d\\d)${TO}((?:19|20)\\d\\d)\\b`); // "2020-2022"
const FIRST_LAST = new RegExp(`\\b(?:years?|yrs?)\\s*(\\d{1,2})${TO}(\\d{1,2})\\b`, 'i'); // "Years 1-5"
// "the prior 3 tax years"
const SO_MANY = /(?<![\d,.$])(\d{1,2})(?=[\s-](?:[a-z]+\s)?(?:years?|months?|quarters?|periods?|weeks?)\b)/i;
/** Whether some of the figures, and not all of them, have this average. */
const ofSome = (list, mean, room) =>
  range(1, 1 << Math.min(list.length, 12)).some((bits) => {
    const some = list.filter((_, i) => bits & (1 << i));
    if (some.length < 2 || some.length === list.length) return false;
    return Math.abs(some.reduce((s, q) => s + q.value, 0) / some.length - mean) <= room;
  });

/** "Average QREs (FY 2020-2022): $27,400,000" below the three years, or as the last row of their table. */
export function averages(file, own, t, done) {
  const last = t.rows.length - 1;
  const inside = range(Math.max(3, last - 2), last + 1).find((r) => AVERAGE.test(t.name(r)));
  let rows = own;
  let r = inside;
  if (r === undefined) {
    const b = file.blocks[file.blocks.indexOf(own.at(-1)) + 1];
    if (!b || b.cells || b.text.length > LONGEST || !AVERAGE.test(b.text)) return [];
    const all = quantities(b.text, { table: true });
    if (all.length !== 1 || /[\p{L}\d]/u.test(b.text.slice(all[0].end))) return [];
    const label = b.text.slice(0, all[0].start).replace(/[\s*_:=-]+$/, '').trim();
    const c = columnOf(readTable(file, own), label, all[0]);
    if (!c) return [];
    const cells = range(0, t.width).map((k) => ({ text: k === 0 ? label : k === c ? all[0].raw.trim() : '' }));
    rows = [...own, { ...b, cells, table: own[0].table, row: (own.at(-1).row ?? own.length) + 1 }];
    r = own.length;
  }
  const x = r === inside ? t : { ...t, ...readTable(file, rows) };
  if (WEIGHED.test(x.name(r))) return [];
  const out = [];
  for (const c of range(1, x.width)) {
    const stated = x.grid[r][c];
    if (!stated?.value || !['money', 'number'].includes(stated.kind) || done.has(`${r},${c}`)) continue;
    const all = range(0, r).filter((y) => x.grid[y][c]).map((y) => [y, c]);
    // "Average for the prior 3 tax years (2020-2022)" leaves out the line of the current year
    const [, first, final] = FROM_TO.exec(x.name(r)) ?? [];
    const year = (y) => Number(/\b(?:19|20)\d\d\b/.exec(x.name(y))?.[0]);
    const dated = first ? all.filter(([y]) => year(y) >= +first && year(y) <= +final) : [];
    const lines = dated.length ? dated : all;
    const parts = lines.filter(([y]) => !SURVEY.test(x.name(y)));
    if (parts.length < lines.length && parts.length < 5) continue; // only the percentiles are shown
    const [, one, end] = FIRST_LAST.exec(x.name(r)) ?? [];
    const count = one ? end - one + 1 : Number(SO_MANY.exec(x.name(r))?.[1] ?? parts.length);
    if (count !== parts.length) continue;
    if (parts.length < 3 || parts.length > 24) continue;
    // totals and other rows of results among the lines
    const other = ([y]) => x.isTotal(y, c) || AVERAGE.test(x.name(y)) || x.grid[y][c].kind !== stated.kind;
    if (parts.some(other)) continue;
    const list = parts.map(([y]) => x.grid[y][c]);
    const mean = list.reduce((s, q) => s + q.value, 0) / list.length;
    const room = list.reduce((s, q) => s + (q.hi - q.lo) / 2, 0) / list.length + (stated.hi - stated.lo) / 2;
    x.tally.sums++;
    const gap = mean - stated.value;
    const share = Math.abs(gap / stated.value);
    if (Math.abs(gap) <= room || share < 0.002 || share > 0.15) continue;
    if (ofSome(list, stated.value, room)) continue;
    done.add(`${r},${c}`);
    out.push({
      r,
      c,
      gap,
      ...proposal(x, [r, c], parts, `(${parts.map((_, i) => letter(i + 1)).join('+')})/${parts.length}`, {
        title:
          `The average of the ${parts.length} lines is ${show(mean, stated.kind, stated.raw)}, ` +
          `but "${x.name(r)}" says ${said(stated)}`,
        premise: 'It is the plain average of all the lines above it.',
        ask: 'Which figure is wrong, or is the average worked out in another way?',
        weight: 80,
        // an average may be weighted, unless it says of what it is made
        loose: !(first || one || /\d/.test(x.name(r))) && !slipped(stated, mean)
      })
    });
  }
  return out;
}
