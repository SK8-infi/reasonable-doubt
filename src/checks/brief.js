// What a text of a few sentences has to come to: "The fee is $300 per hour. For 10 hours that is $3,500."
//
// In a long paper the other checks wait for words that leave no choice, because the reason for an odd figure may stand
// on any other page. A text of a few sentences has no other page. So here the units decide what belongs together, see
// src/units.js. A figure is doubted only when the units leave one way to work it out, and when no other way of
// reckoning with the figures of the text leads to it either.
import { readQuantity, show } from '../quantity.js';
import { measured, working, reached, near, clock } from '../units.js';
import { brief, cut, calculate, apart, oneCurrency, sum, known, remember } from './passage.js';
import { overWhole, noParts, goesOn } from './parts.js';

const MOST = 8; // figures in one passage
const LONGEST = 260; // characters
// words that leave room for another figure
const UNSURE =
  /\b(?:e\.g|for\s+(?:example|instance)|such\s+as|about|approximately|roughly|around|nearly|almost|over|under|more\s+than|less\s+than|at\s+least|at\s+most|up\s+to|between|average|estimated?|maximum|minimum|or\s+more|capped?|except|excluding|unless|if|either|whichever|respectively|compound\w*|adjusted|net|gross|including|includes?|some|other|others|another|several|also|greater|lesser|higher|lower|larger|smaller|exceed\w*|excess|primarily|mainly|largely|principally|mostly|chiefly|partly|notably|not)\b/i;

// the sentences of a short text end also after "in Q2." and "Total: 5?"
const ENDS =
  /(?<=[\p{L}\d)\]"\u201d%]{2})(?<!\b(?:No|Mr|Mrs|Ms|Dr|Inc|Ltd|Co|Corp|St|vs|U\.S))[.;!?](?=[*_]*\s+["\u201c(*_]*[\p{Lu}(])/gu;
// what stands around the text of a message: "On 3 December at 10:14 Tom wrote:", "350 Fifth Avenue, Suite 4200"
const AROUND = [
  /\bwrote:\s*$|^\W*(?:tel|phone|ph|fax|mobile|cell|direct|office|sent)\b\.?\s*:/i,
  /^\W*\d{1,5}\w?\s+(?:[A-Z][\w.]*\s+){1,4}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Square|Plaza)\b(?:[\s,.]+(?:\d{1,6}(?:st|nd|rd|th)?|[A-Z][\w.]*))*\W*$/,
  /^\W*(?:[A-Z][\w.]*[\s,]+){1,4}[A-Z]{2}\s+\d{5}(?:-\d{4})?\W*$/
];
/** The passages of a short text: its paragraphs, or all its lines together when they are as short as "Rent: $2,000". */
function* passages(file) {
  const lines = file.blocks.filter((b) => b.text.trim() && !AROUND.some((re) => re.test(b.text)));
  if (lines.length > 1 && lines.every((b) => b.text.length < 90)) yield lines;
  else for (const b of lines) yield [b];
}

const OVER = /^[^.;,:]{0,30}\b(?:over|in|during|within|across)\s+(?:(?:the|these|those|last|past|first)\s+){0,2}$/i;
// "over two months" is a time and no limit
const SPELL = /\bover\s+(?:the\s+)?(?:[\w-]+\s+){0,2}(?:days?|weeks?|months?|years?|hours?|weekend)\b/gi;
const PAUSE = /\b(?:break|lunch|pause|rest|work\w*|shift|open\w*|clos\w*|stud\w+|bill\w*)\b/i;
const ENDING = /\b(?:so|thus|therefore|ends?|ending|finish\w*|over|done|until)\b/i;
const MINUTES = /^\s*(?:hours?|hrs?|h)\.?,?\s*(?:and\s+)?(\d{1,2})\s*min/i;
/** "The meeting starts at 9 am and ends at 10 am, so it lasts two hours." */
function* hours(file, tally) {
  for (const b of file.blocks)
    for (const x of b.text.length > LONGEST ? [] : measured(b.text)) {
      if (x.rough || UNSURE.test(sentenceOf({ ...x, block: b }))) continue;
      if (/\b(?:hours?|hrs?|h)\.?,?\s*(?:and\s+)?$/i.test(b.text.slice(0, x.start))) continue;
      const r = clock(b.text, x);
      if (!r) continue;
      const last = r.parts.c;
      const says =
        x.total ||
        x.equals ||
        x.so ||
        x.has ||
        // "starts at 6 pm and is 90 minutes long, so it ends at 7 pm"
        (
          x.start < last.start &&
          ENDING.test(b.text.slice(x.end, last.start))
        ) ||
        (last.end < x.start && !/[.;!?]\s/.test(b.text.slice(last.end, x.start)));
      if (!says || known(tally, file, b, x)) continue;
      remember(tally, file, b, x);
      const value = calculate(r.formula, r.parts);
      const more = MINUTES.exec(b.text.slice(x.end));
      if (near(value, x.value + (more ? more[1] / 60 : 0))) tally.sums++;
      // a break may be left out
      else if (!more && (value < x.value || !PAUSE.test(b.text))) {
        const [from, to] = Object.values(r.parts).map((q) => q.raw);
        yield {
          ...sum(file, b, x, r.formula, r.parts, [], r.premise),
          title: `From ${from} to ${to} is ${show(value)} ${x.time}${value === 1 ? '' : 's'}, not ${show(x.value)}`
        };
      }
    }
}

const YEAR = '(?<year>(?:18|19|20)\\d\\d)';
const SINCE = new RegExp(
  `\\b(?:born|founded|established|built|opened|incorporated|formed|started|married|since)\\b[^.;!?\\d]{0,40}?${YEAR}(?!\\d)`,
  'giu'
);
const AGE =
  /(?<![\d.,$])(?<n>\d{1,3})(?:\s+years?\s+old|(?:st|nd|rd|th)\s+(?:anniversary|birthday)|(?=\s+in\s+(?:19|20)\d\d))/giu;
/** "He was born in 1990 and is 40 years old in 2025", "founded in 2010, its 20th anniversary in 2025". */
function* ages(file, tally) {
  for (const b of file.blocks) {
    const [born, ...more] = b.text.matchAll(SINCE);
    const ages = [...b.text.matchAll(AGE)].filter(
      (m) => /\s(?:old|anniversary|birthday)$/i.test(m[0]) || /\bturn(?:s|ed|ing)?\s*$/i.test(b.text.slice(0, m.index))
    );
    const years = [...b.text.matchAll(/(?<!\d)(?:18|19|20)\d\d(?!\d)/g)];
    if (!born || more.length || ages.length !== 1 || years.length !== 2 || UNSURE.test(b.text)) continue;
    const place = (raw, start) => ({ ...readQuantity(raw), raw, start, end: start + raw.length });
    const [first, last] = years.map((m) => place(m[0], m.index));
    const x = place(ages[0].groups.n, ages[0].index);
    if (first.start !== born.index + born[0].length - 4 || last.value <= first.value) continue;
    const age = last.value - first.value;
    // before the birthday of that year
    if (x.value === age || (x.value === age - 1 && /old$/i.test(ages[0][0]))) tally.sums++;
    else yield sum(file, b, x, 'c-b', { b: first, c: last }, [], 'Both years belong to the same story.');
  }
}

/** Every figure that a short text calls a total, a result or a rest, against the way in which it says so. */
export function* briefSums(file, files, tally) {
  if (!brief(file)) return;
  yield* hours(file, tally);
  yield* ages(file, tally);
  for (const blocks of passages(file)) {
    const text = blocks.map((b) => b.text).join('\n');
    if (text.length > LONGEST) continue;
    const all = blocks.flatMap((block, line) => measured(block.text).map((q) => ({ ...q, block, line })));
    if (all.length < 2 || all.length > MOST) continue;
    const between = (a, b) =>
      a.block === b.block
        ? a.block.text.slice(Math.min(a.end, b.end), Math.max(a.start, b.start))
        : `${a.block.text.slice(a.end)}\n${b.block.text.slice(0, b.start)}`;
    // what a result was worked out from does not count again in the next one
    let open = [];
    const used = new Set(all.filter((q) => q.limit));
    const doubts = [];
    for (const x of all) {
      const before = open;
      open = [...open, x];
      if (!(x.total || x.equals || x.rest || x.so || x.each) || x.rough || x.limit) continue;
      const after = all.filter(
        (q) => !before.includes(q) && q !== x && !(q.total || q.rest) && all.indexOf(q) > all.indexOf(x)
      );
      for (const others of [before, [...before, ...after]]) {
        if (!others.length || !oneCurrency([x, ...others])) continue;
        const r = working(x, others, between, text);
        const parts = Object.values(r?.parts ?? {});
        // what stands behind a figure explains it only as a price or a rate: "$1,500 in total. Each ticket costs $8."
        if (!r || (others !== before && !(r.formula.includes('*') && parts.some((q) => q.per)))) continue;
        open = open.filter((q) => !parts.includes(q));
        for (const q of [x, ...parts]) used.add(q);
        if (known(tally, file, x.block, x)) break;
        const value = calculate(r.formula, r.parts);
        if (near(value, x.value)) {
          remember(tally, file, x.block, x);
          tally.sums++;
        } else if (
          !apart(value, x.value, 2) &&
          !others.some((q) => q.rough) &&
          ![x, others.at(-1)].some((q) => UNSURE.test(sentenceOf(q).replace(SPELL, ''))) &&
          !reached(x, others, text, x.kind === 'number' && !/[*/]/.test(r.formula))
        )
          doubts.push({ x, r, value });
        break;
      }
    }
    // "That's 22 motions over two months"
    const spell = (q) => q.time && all.some((x) => used.has(x) && x.end < q.start && OVER.test(between(x, q)));
    // a figure that no calculation uses may be the reason for the odd one
    if (all.some((q) => !used.has(q) && !spell(q))) continue;
    for (const { x, r, value } of doubts) {
      remember(tally, file, x.block, x);
      yield told(file, x, r, value);
    }
  }
}
const sentenceOf = (q) => {
  const [from, to] = cut(q.block.text, ENDS).find(([, end]) => q.start < end) ?? [0];
  return q.block.text.slice(from, to);
};

function told(file, x, r, value) {
  const d = sum(file, x.block, x, r.formula, r.parts, [], r.premise);
  const [base, p] = Object.values(r.parts).map((q) => q.raw.trim());
  if (r.percent && Object.keys(r.parts).length === 2)
    d.title = `${r.percent === 'of' ? `${p} of ${base}` : `${base} ${r.percent} ${p}`} is ${show(value, x.kind)}, not ${x.raw.trim()}`;
  return d;
}

const LETTERS = 'bcdefghijklm'.split('');
const MADE_OF =
  /^[^.;:<>()\d]{0,60}?(?:(?::\s|\u2014|\()\s*(?:the\s+)?|\b(?:consist(?:s|ed|ing)?\s+of|(?:made\s+up|composed|comprised)\s+of|compris(?:es|ed|ing)|(?:divided|split|broken\s+down)\s+(?:into|between|among|as\s+follows:?)|namely|i\.e\.,?)\s[^.;:()\d]{0,30})$/i;
const LABEL =
  /\b(?:tier|phase|section|no\.?|level|class|series|line|item|type|step|exhibit|part|article|clause|schedule|option|version|stage|lot|group|zone|category|round|form|chapter|table|page|paragraph|note|site|building|unit|room|floor|suite|day|week|month|year)\s*#?$/i;
/** "The board has seven members: three from A, two from B and one independent." Small numbers count here, too. */
export function* briefParts(file, files, tally) {
  if (!brief(file)) return;
  for (const b of file.blocks)
    for (const [from, to] of cut(b.text, ENDS)) {
      const all = to - from > LONGEST ? [] : measured(b.text).filter((q) => q.start >= from && q.end <= to);
      if (all.length < 3 || all.length > 10) continue;
      const x = all[0];
      const gap = b.text.slice(x.end, all[1].start);
      if (!MADE_OF.test(gap) || x.kind === 'percent' || !oneCurrency(all) || goesOn(gap, b.text.slice(from, to)))
        continue;
      const shut = /\(\s*(?:the\s+)?$/i.test(gap) ? b.text.indexOf(')', x.end) : to;
      const parts = all.slice(1).filter((q) => q.end <= shut);
      const words = parts.map((q, i) => b.text.slice(i ? parts[i - 1].end : x.end, q.start));
      const inside = b.text.slice(all[1].start, shut);
      if (parts.length < 2 || UNSURE.test(b.text.slice(from, to)) || noParts(inside) || known(tally, file, b, x))
        continue;
      const alike = parts.every(
        (q) =>
          q.kind === x.kind &&
          !q.per &&
          !q.factor &&
          (!x.time || !q.time || q.time === x.time) &&
          !(q.time && !x.time)
      );
      // "16,000,000 shares, consisting of 14,200,000 shares and 820,000 options"
      const same = parts.filter((q) => q.nouns.some((w) => x.nouns.includes(w))).length;
      if (!alike || (same && same < parts.filter((q) => q.nouns.length).length)) continue;
      if (words.some((w) => LABEL.test(w)) || !/(?:,|\s)(?:and|&|plus)\s/.test(words.at(-1))) continue;
      // "for the head of one committee — $3,000, for the head of another — $2,000": the first is one of the list, too
      const signs = [x, ...parts].map((q) => /[:\u2013\u2014](?=\s*$)/.exec(b.text.slice(from, q.start))?.[0]);
      if (!x.total && signs[0] && signs.every((s) => s === signs[0])) continue;
      if (words.slice(1).some((w) => !/[,&+]|\b(?:and|plus)\b/.test(w))) continue;
      const formula = parts.map((_, i) => LETTERS[i]).join('+');
      const named = Object.fromEntries(parts.map((q, i) => [LETTERS[i], q]));
      const value = calculate(formula, named);
      if (near(value, x.value)) tally.sums++;
      // too far apart to be all of it
      else if (!apart(value, x.value, 2))
        yield sum(file, b, x, formula, named, [], 'These are all the parts of the whole.');
    }
}

const PARTY =
  /\b(?:(?:co-?)?founders?|investors?|pool|series\s+[a-h]|seed|angels?|employees|shareholders?|partners?|team|vcs?|public|heirs?|wife|husband|son|daughter|brother|sister|charity)\b/i;
const SHARING =
  /\b(?:pa(?:y|ys|id|yable)|due|split|divid\w*|allocat\w*|distribut\w*|own\w*|hold\w*|held|receiv\w*|gets?|s[eo]ll?s?|sold|g[ai]v\w*|leav\w*|left|bequeath\w*|invest\w*|consist\w*|compos\w*|compris\w*|go(?:es)?|shares?|assign\w*|transfer\w*|made\s+up|spend\w*|spent)\b/i;
const WHOLE = /^\s*of\s+(?:the|his|her|its|their|my|our|your|all)?\s*((?:[\p{L}'\u2019-]+\s*){1,3})/iu;
const LAID_OUT =
  /^(?:\s+of\s+[^,;.%]{1,40}?)?\s*(?:to|by|for|on|at|upon|up\s?front|down|after|when|goes?|now|today|immediately|before|within|stays?|belongs?)\b/i;
/** "The buyer pays 20% upfront, 30% on delivery and 60% on completion": together more than the whole. */
export function* briefShares(file, files, tally) {
  if (!brief(file)) return;
  for (const b of file.blocks)
    for (const [from, to] of cut(b.text, ENDS)) {
      const all = to - from > LONGEST ? [] : measured(b.text).filter((q) => q.start >= from && q.end <= to);
      const q = all.filter((x) => x.kind === 'percent');
      if (q.length < 2 || q.length !== all.length || q.length > 10 || UNSURE.test(b.text.slice(from, to))) continue;
      const after = q.map((x, i) => b.text.slice(x.end, q[i + 1]?.start ?? to));
      const before = q.map((x, i) => b.text.slice(q[i - 1]?.end ?? from, x.start));
      // "Founders keep 60%, investors get 30% and the option pool is 15%"
      const table =
        q.length > 2 &&
        before.every((s) => PARTY.test(s)) &&
        !/\b(?:from|dilut\w*|down|up)\b/i.test(b.text.slice(from, to));
      const wholes = new Set(after.map((s) => WHOLE.exec(s)?.[1].trim().split(/\s+/)[0].toLowerCase()).filter(Boolean));
      const list = SHARING.test(b.text.slice(from, q[0].start)) && after.every((s) => LAID_OUT.test(s));
      if (!(list || table) || wholes.size > 1) continue;
      if (
        after.slice(0, -1).some((s) => !/[,;&]|\band\b/.test(s)) ||
        /\b(?:interest|rate|tax|increase|discount|turnout|votes?|market|approv\w*|versus|vs|instead|compared|whereas|requir\w*)\b/i.test(
          b.text.slice(from, to)
        )
      )
        continue;
      if (known(tally, file, b, q[0])) continue;
      const total = q.reduce((v, x) => v + x.value, 0);
      if (total < 1.005) {
        if (total > 0.995) tally.sums++;
        continue;
      }
      yield overWhole(file, b, q);
    }
}
