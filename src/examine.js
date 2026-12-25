// Runs every check, passes each proposed doubt through the kernel, and ranks what survives.
import { verify } from './kernel.js';
import { quantities, figuresOf } from './quantity.js';
import { wordsAgainstDigits, sharesInWords, impossibleRanges } from './checks/figures.js';
import { digitsInWords } from './checks/in-words.js';
import { tableArithmetic } from './checks/tables.js';
import { balanced } from './checks/balance.js';
import { listArithmetic } from './checks/lists.js';
import { writtenOut, sentenceArithmetic } from './checks/prose.js';
import { pricedPieces, valuedShares } from './checks/each.js';
import { withCells } from './checks/passage.js';
import { splitAmounts, totalOfItems } from './checks/split.js';
import { asFollows } from './checks/as-follows.js';
import { wholeAndParts, moreThanAll } from './checks/parts.js';
import { relatedFigures, sharesOfNamed } from './checks/relations.js';
import { twoFigures } from './checks/twice.js';
import { plainParts, plainShares } from './checks/plain.js';
import { plainResults } from './checks/results.js';
import { calendar, termLength, backwards } from './checks/dates.js';
import { countedDays, countedFromNames, plainDays } from './checks/deadlines.js';
import { deadReferences, missingAttachments, doubleDefinitions, leftovers } from './checks/structure.js';
import { legalForms, spellings } from './checks/names.js';
import { alteredQuotes } from './checks/quotes.js';

export const CHECKS = {
  wordsAgainstDigits,
  digitsInWords,
  sharesInWords,
  impossibleRanges,
  tableArithmetic,
  balanced,
  writtenOut,
  sentenceArithmetic,
  pricedPieces,
  valuedShares,
  splitAmounts,
  totalOfItems,
  asFollows,
  wholeAndParts,
  moreThanAll,
  relatedFigures,
  sharesOfNamed,
  twoFigures,
  listArithmetic,
  plainResults,
  plainParts,
  plainShares,
  countedDays,
  countedFromNames,
  plainDays,
  calendar,
  termLength,
  backwards,
  deadReferences,
  missingAttachments,
  doubleDefinitions,
  leftovers
};
/** The checks that read sentences. They read those in the cells of a table as well. */
const SENTENCES = new Set([
  sentenceArithmetic, pricedPieces, valuedShares, splitAmounts, asFollows, wholeAndParts, moreThanAll, relatedFigures, plainResults, plainParts,
  plainShares, plainDays
]);
const checked = (file, files, tally, checks = Object.values(CHECKS)) =>
  checks.flatMap((check) => [...check(SENTENCES.has(check) ? withCells(file) : file, files, tally)]);
const RANK = { proved: 0, if: 1, argued: 2 };
/** Doubts about the state of the papers rather than what they say. Reports list them apart. */
export const housekeeping = (d) =>
  ['blank', 'file-fact'].includes(d.rule) ||
  (d.rule === 'no-such-part' && d.proof.kind !== 'section') ||
  (d.rule === 'defined-twice' && d.weight < 90) ||
  (d.rule === 'two-spellings' && d.weight < 50);

/** Doubts that need no AI. `files` is a list of { name, blocks, facts }. A `draft` is checked against them. */
export function examine(files, { draft } = {}) {
  const tally = {
    files: files.length,
    passages: 0,
    figures: 0,
    words: 0,
    sums: 0,
    dates: 0,
    references: 0,
    definitions: 0,
    quotes: 0,
    excused: [],
    unchecked: []
  };
  const raw = [];
  for (const f of files) {
    tally.passages += f.blocks.length;
    for (const b of f.blocks) tally.figures += figuresOf(b).length;
    raw.push(...checked(f, files, tally));
  }
  raw.push(...legalForms(files), ...spellings(files));
  const found = settle(raw, files);
  if (draft) {
    // What the draft copies from the sources is already covered there.
    const copied = (d) =>
      d.exhibits.every((e) => {
        const m = e.mark ?? [];
        const t = m.length ? e.quote.slice(Math.min(...m.map((x) => x[0])), Math.max(...m.map((x) => x[1]))) : e.quote;
        return t.length > 8 && files.some((f) => f.blocks.some((b) => b.text.includes(t)));
      });
    // So is a sum or a count of days that it takes over in its own words: "$685.0M + $67.0M = $740.0M" for "$685M +
    // $67M = $740M".
    const count = (d) => d.proof?.working?.replace(/(\d)\.0+(?!\d)/g, '$1');
    const told = new Set(found.doubts.map(count).filter(Boolean));
    // A memo may mention exhibits and sections of other papers, and may leave blanks to be filled in.
    const fit = Object.values(CHECKS).filter((c) => ![leftovers, deadReferences, missingAttachments].includes(c));
    const own = checked(draft, files, tally, fit).filter((d) => !copied(d) && !told.has(count(d)));
    found.draft = settle([...alteredQuotes(draft, files, tally), ...own], [...files, draft]).doubts;
  }
  delete tally.known;
  return { ...found, checked: tally };
}

const SIDES = {
  'words-digits': { w: 0, d: 1 },
  'same-quantity': { a: 0, b: 1 },
  'empty-range': { min: 0, max: 1 },
  'broken-limit': { limit: 0, value: 1 },
  'date-shift': { period: 0, to: 1 },
  'day-count': { n: 1 },
  weekday: { date: 1 }
};
/**
 * Marks the figures of a proof in its exhibits. Each mark is [start, end, part]: 0 and 1 are the two sides that clash,
 * 2 is a figure used in the working.
 */
function marked(d) {
  const figures = Object.entries(d.proof?.figures ?? {});
  const out = d.exhibits.map((e) => ({ ...e, mark: [] }));
  for (const [name, f] of figures) {
    const e = out[f.exhibit];
    const here = quantities(e.quote, { table: / \| /.test(e.quote) }).filter(
      (x) => x.raw.trim() === f.raw.trim()
    )[f.nth ?? 0];
    const a = here?.start ?? e.quote.indexOf(f.raw);
    if (a >= 0)
      e.mark.push([
        a,
        a + (here ? here.end - here.start : f.raw.length),
        SIDES[d.rule]?.[name] ?? (name === d.proof.stated ? 1 : 2)
      ]);
  }
  if (d.rule === 'weekday') {
    const a = out[0].quote.toLowerCase().indexOf(d.proof.weekday.toLowerCase());
    if (a >= 0) out[0].mark.unshift([a, a + d.proof.weekday.length, 0]);
  }
  return out.map(
    (e, i) =>
      e.mark.length
        ? e
        : {
            ...e,
            mark: (d.exhibits[i].mark ?? []).map(([a, b, part]) => [a, b, part ?? (d.exhibits.length === 2 ? i : 0)])
          }
  );
}

/** The kernel decides. Returns the doubts that hold, best first, and what was thrown away and why. */
export function settle(raw, files) {
  const doubts = [];
  const rejected = [];
  const seen = new Set();
  for (const { others, ...d } of raw) {
    const also = (others ?? []).flatMap((x) => {
      const v = verify({ rule: d.rule, ...x }, files);
      return v.ok ? [{ ...x, shown: v.shown }] : [];
    });
    const v = verify(d, files);
    if (!v.ok) {
      rejected.push({ ...d, why: v.why });
      continue;
    }
    const key = `${d.rule}|${d.exhibits.map((e) => `${e.file}@${e.at}`).sort().join('|')}|${d.grade === 'argued' || v.grade === 'argued' ? d.title : v.shown}`;
    if (seen.has(key)) continue;
    seen.add(key);
    doubts.push({
      ...d,
      exhibits: marked(d),
      title: d.title ?? v.shown,
      grade: v.grade,
      shown: v.shown,
      ...(also.length && { others: also })
    });
  }
  // A slip leaves a small gap. A wide gap, a total over two lines, or a row that breaks a pattern often has a reason
  // the page does not give, so these checks call such a doubt "loose". It is kept, and listed after the others.
  doubts.sort((a, b) => !!a.loose - !!b.loose || RANK[a.grade] - RANK[b.grade] || (b.weight ?? 0) - (a.weight ?? 0));
  return { doubts: doubts.map((d, i) => ({ ...d, id: `D${i + 1}` })), rejected };
}
