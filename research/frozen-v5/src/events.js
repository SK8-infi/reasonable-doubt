// Days that a paper gives a name: "Petition Date: March 14, 2025", "March 15, 2022 (the "Effective Date")", "The
// closing is on March 31, 2026". A period counted from such a day is read with the date in the place of the name. The
// kernel uses this file as well.
import { DATE, quantities, upTo } from './quantity.js';
import { WEEKDAYS } from './named-days.js';
import { deadlines } from './deadline.js';

const D = DATE.source.replace(/\(\?<\w+>/g, '(?:');
const WORD = "\\p{L}[\\p{L}\\d\\u2019'/&-]*";
const NAME = `${WORD}(?:\\s+(?:(?:of|for)\\s+(?:the\\s+)?)?${WORD}){0,4}?`;
const DAY = `(?:(?:${WEEKDAYS.join('|')}),?\\s+(?:the\\s+)?)?(?<date>${D})`;
const QUOTED = /["\u201c]/;
const YEAR = /\d{4}/;
const ON_WEEKDAY = new RegExp(`\\son\\s+(?:${WEEKDAYS.join('|')})`);
const PUT =
  '(?:is|was|shall\\s+be|will\\s+be|takes\\s+place|took\\s+place|will\\s+take\\s+place|occurs|occurred|falls|fell)';
const PLANNED =
  '(?:(?:scheduled|set|planned|expected|due|fixed)\\s+(?:for|to\\s+(?:be|take\\s+place|occur)\\s+on)\\s+|on\\s+)?';
// each with what a text must have before it is worth looking
const GIVEN = [
  // "Closing Date" means March 31, 2026
  [
    QUOTED,
    `["\\u201c](?<name>${NAME})["\\u201d]\\s*\\)?\\s*(?:(?:shall\\s+)?means?|${PUT}|:)\\s*(?:the\\s+date\\s+(?:of\\s+)?)?${PLANNED}${DAY}`
  ],
  // as of March 15, 2022 (the "Effective Date")
  [
    QUOTED,
    `(?<date>${D})\\s*,?\\s*\\((?:(?:hereinafter|herein)\\s+)?(?:(?:referred\\s+to\\s+as|called)\\s+)?(?:the\\s+|such\\s+date,?\\s+the\\s+|this\\s+)?["\\u201c](?<name>${NAME})["\\u201d]\\s*\\)`
  ],
  // Petition Date: March 14, 2025
  [YEAR, `(?:^|[|\\n.;]\\s*)[*_\\s\\u2022-]*(?<name>${NAME})[*_\\s]*[:|][*_\\s]*${DAY}(?=[*_\\s]*(?:$|[|\\n.;,(]))`],
  // The closing is on March 31, 2026
  [
    YEAR,
    `(?:^|[.!?;:]\\s+|\\n|\\b(?:[Tt]he|[Oo]ur|[Tt]heir|[Ii]ts)\\s+)(?<name>${NAME})\\s+${PUT}\\s+${PLANNED}${DAY}`
  ],
  // The meeting is on Monday
  [
    ON_WEEKDAY,
    `(?:^|[.!?;:]\\s+|\\n|\\b(?:[Tt]he|[Oo]ur)\\s+)(?<name>${NAME})\\s+${PUT}\\s+on\\s+(?<date>${WEEKDAYS.join('|')})(?=\\s*(?:[.;!]|$|,(?!\\s*(?:the\\s+)?(?:\\d|\\p{Lu}))))`
  ]
].map(([needs, s]) => ({ needs, re: new RegExp(s, 'gu') }));
const OF_DATE = GIVEN[1].re;
const DAY_NAME =
  /\b(?:date|day|time|closing|deadline|commencement|expir\w*|terminat\w*|maturity|execution|signing|anniversary|launch|start|end|completion|cod|petition|default|cut-?off|hearing|meeting|filing)\b/i;
// words that name no event
const NOT_A_NAME =
  /^(?:it|this|that|there|which|who|he|she|they|we|you|i|and|or|date|day|dated?|today|tomorrow|yesterday|agreement|contract|as\s+of|on|by|from|to|until|section|period|term)$/i;
/** "the Closing Date" and "Closing" are one name. */
export const nameOf = (s) =>
  s.replace(/^(?:the|our|their|its|this|such|a|an)\s+/i, '')
    .replace(/\s+/g, ' ')
    .replace(/(?<=\S)\s+(?:date|day)$/i, '')
    .trim();

/** The days that a text gives a name, as { name, date, start, end }. */
export function namesIn(text) {
  const out = [];
  for (const { needs, re } of GIVEN) {
    if (!needs.test(text)) continue;
    for (const m of text.matchAll(re)) {
      const name = nameOf(m.groups.name);
      if (name.length < 4 || NOT_A_NAME.test(name)) continue;
      // in "dated 11 July 2025 (the "Sublease")" the name belongs to the paper
      if (re === OF_DATE && !DAY_NAME.test(m.groups.name)) continue;
      const at = m.index + m[0].lastIndexOf(m.groups.date);
      out.push({
        name,
        date: m.groups.date,
        start: m.index + m[0].indexOf(m.groups.name),
        end: at + m.groups.date.length
      });
    }
  }
  return out;
}

/** Every named day of a file: its name, and each place that gives it a date. */
export function events(file) {
  if (file.events) return file.events;
  const all = new Map();
  for (const b of file.blocks) {
    if (!/\d{4}|day\b/.test(b.text)) continue;
    for (const x of namesIn(b.text)) all.set(x.name, [...(all.get(x.name) ?? []), { ...x, block: b }]);
  }
  return (file.events = all);
}
/** True when a file gives a named day one date only, however it is written. */
export const oneDate = (file, name) => {
  const value = (s) => quantities(s).find((q) => q.kind === 'date')?.value ?? s;
  return new Set((events(file).get(name) ?? []).map((x) => value(x.date))).size === 1;
};

const AROUND = 700;
const quote = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
/**
 * Deadlines that a passage counts from a named day, as `deadlines` returns them, each with the name and its day. The
 * name is replaced by the date and the passage is read again. Positions are those of the passage as it stands.
 */
export function countedFrom(text, name, date) {
  const use = new RegExp(
    `(?<=\\b(?:from|after|following|of|before|to|preceding)\\s+)(?:(?:the|such|said|its|our|your|their|this)\\s+)?(?:date\\s+of\\s+(?:the\\s+)?)?${quote(name)}(?:\\s+[Dd]ate)?(?![\\p{L}\\d'\\u2019-])`,
    'gu'
  );
  const out = [];
  for (const m of text.matchAll(use)) {
    const [from, to] = [m.index, m.index + m[0].length];
    // only what stands around it, since a paragraph can be as long as a contract
    const before = upTo(text, from, AROUND);
    const cut = from - before.length;
    const longer = date.length - m[0].length;
    /** A position in the text with the date, as one in the text with the name. */
    const back = (at) => {
      if (at <= before.length) return cut + at;
      return at < before.length + date.length ? to : cut + at - longer;
    };
    const put = (d) => ({ ...d, start: back(d.start), end: back(d.end) });
    for (const e of deadlines(before + date + text.slice(to, to + AROUND)))
      if (e.from.start === before.length)
        out.push({
          ...e,
          name: m[0],
          start: back(e.start),
          end: back(e.end),
          period: e.period.map(back),
          from: { ...put(e.from), raw: m[0] },
          to: put(e.to)
        });
  }
  return out;
}
