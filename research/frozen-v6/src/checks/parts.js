// A whole and its parts, in words instead of signs: "$500,000, consisting of $300,000 in cash and $150,000 in shares",
// "Ann owns 60% and Bob owns 50% of the company".
import { excerpt } from '../excerpt.js';
import { figuresOf } from '../quantity.js';
import { bare } from '../currency.js';
import {
  brief, plain, sentences, bySentence, skeleton, calculate, near, apart, oneCurrency, sum, remember
} from './passage.js';

const SIGNS = /[+=\u00d7\u00f7*]|\s[xX]\s|\b(?:plus|minus|times|multiplied|divided)\b/;
const COMPOSED =
  /\b(?:consist(?:s|ed|ing)?\s+of|(?:made\s+up|composed|comprised)\s+of|compris(?:es|ed|ing)|(?:divided|split|broken\s+down|allocated|apportioned)\s+(?:into|between|among|as\s+follows)|(?:the\s+)?sum\s+of)\b/i;
// "The budget is $10,000: $4,000 for travel, ..." and "a budget of $10,000 ($4,000 for travel, ...)"
const OPENS =
  /^\s*(?:(?:shares|units|options|votes|members|employees|people|hours|seats|rooms|items)\s*)?(?:[:\u2014](?=\s)|\u2013\s|\()\s*$/i;
const IN_TOTAL =
  /^[^,;:()\d]{0,70}(?:,\s*|\s+)(?:(?:for|in|making|giving|with|or)\s+(?:an?\s+|the\s+)?(?:grand\s+|combined\s+|overall\s+)?(?:total|aggregate|sum)(?:\s+(?:amount|cost|price|fee|consideration))?\s+of|(?:amounting|adding\s+up|which\s+adds\s+up|which\s+add\s+up|which\s+amounts?)\s+to(?:\s+a\s+total\s+of)?|which\s+(?:totals?|makes)|totall?ing|in\s+total,?|altogether,?|in\s+all,?)\s*$/i;
const AFTER_TOTAL = /^\s*(?:in\s+(?:total|all)|altogether)\b/i;
const COMMA = /^[^,;:()\d]{0,80}(?:,|\band\b|,\s*and\b)[^,;:()\d]{0,40}$/;
const NOT_PARTS =
  /\b(?:includ\w+|excluding|of\s+which|less|net\s+of|minus|after|before|until|remain\w*|up\s+to|at\s+least|exceed\w*|minimum|maximum|or|either|respectively|among\s+other\w*|such\s+as|for\s+example|e\.g|etc|each|per|annually|monthly|a\s+(?:year|month|week|day)|apiece|every|times|between|whichever|greater|lesser|additional|further|installments?|instalments?|increas\w*|decreas\w*|discount\w*|approximately|about|roughly|over|under|other|others|target\w*|overstated|understated|against|reduc\w*|offset\w*|deduct\w*|annual|one-time|recurring|yearly|(?:up|down)\s+from|versus|vs|compared)\b|\/|@|%\s+of\b/i;
// "comprising primarily"
const PARTLY =
  /\b(?:primarily|mainly|largely|principally|mostly|notably|chiefly|approximately|about|roughly|in\s+part|partly|at\s+least|up\s+to|initially)\b/i;
// words that promise the whole list, however far the figures are apart
const ALL_OF_IT =
  /\b(?:consist|made\s+up|composed|comprised\s+of|sum\s+of|divided|split|broken|allocated|apportioned)/i;
// "$200 million as of December 31, 2024, and $193 million as of March 31, 2025": the same thing on two days
const TWO_DAYS = /\bas\s+(?:of|at)\s+([^,;]{3,25}(?:,\s*\d{4})?)[^]*\bas\s+(?:of|at)\s+(?!\1)/i;
/** Whether the words between figures make them something else than the parts of a whole. */
export const noParts = (words) => NOT_PARTS.test(words) || TWO_DAYS.test(words);
// "(e.g., injections at $1,450,000 and monitoring at $180,000, totaling $2,300,000)" does not promise the whole list
const EXAMPLES = /\b(?:e\.g\.|for\s+(?:example|instance)|such\s+as|includ(?:es?|ing)|among\s+other)[^()]*$/i;
const LAST = /(?:,|\s)\s*(?:and|&|as\s+well\s+as)\s+(?:[^,;:]{0,60}\s)?$/i;
const NOUN = /^\s*(?:additional\s+|authorized\s+)?([\p{L}-]+)/u;
const THINGS =
  /^(?:shares|units|options|warrants|notes|votes|members|employees|people|persons|acres|hours|days|tons|seats|licen[cs]es|copies|rooms|apartments|pages|vehicles|parts|items)$/i;
// "1,000 shares: 400 are held by Ann, 300 by Bob and 300 by Cem"
const BARE = /^(?:are|is|by|to|for|go|goes|went|held|owned|belong|issued)$/i;
/** "consisting of (a) wages of $1,290,000 in 2019 and $1,680,000 in 2020;": the list goes on with "(b)". */
export const goesOn = (gap, sentence) => /(?:^|[\s(])(?:a|i|1)\)\s/i.test(gap) && /;\s*$/.test(sentence);
const letters = 'bcdefghijklmnopqrstuvwxyz'.split('');
const count = (text, sign) => text.split(sign).length - 1;
/** How many brackets a piece of text opens and does not close. */
const opened = (text) => count(text, '(') - count(text, ')');

/** True when some of the figures give the total already, or when some of them are taken off the others. */
function someOf(parts, total, exact) {
  const room = 0.0035 * Math.abs(total.value) + (exact ? 0 : total.hi - total.lo);
  const signs = parts.length > 7 ? [0, 1] : [0, 1, -1];
  const reach = (i, s) =>
    i === parts.length ? Math.abs(s - total.value) <= room : signs.some((k) => reach(i + 1, s + k * parts[i].value));
  return reach(0, 0);
}

/** "$500,000, consisting of $300,000 in cash and $150,000 in shares", "$4,000, $3,000 and $2,000, $10,000 in total" */
export function* wholeAndParts(file, files, tally) {
  const short = brief(file);
  for (const b of file.blocks) {
    if (b.cells) continue;
    const all = figuresOf(b).filter((x) => x.kind !== 'date');
    if (all.length < 3) continue;
    for (const [from, to, q] of bySentence(b.text, all)) {
      if (q.length < 3 || SIGNS.test(b.text.slice(from, to))) continue;
      const text = (a, z) => b.text.slice(a, z);
      const noun = (x) => NOUN.exec(text(x.end, x.end + 40))?.[1].toLowerCase() ?? '';
      /** The figures of a list, when they are all of one kind and the list ends in "and". */
      const listOf = (list, whole, words) => {
        // "110 shares, consisting of 100 shares of A and 10 shares of B": numbers have to count the same thing
        const thing = whole.kind === 'number' ? noun(whole) : null;
        if (thing !== null && !THINGS.test(thing)) return null;
        const same = (x) => noun(x) === thing || (!x.unit && BARE.test(noun(x)));
        // "$462,500 for one claim (disputed at $3,200,000) and ...": what a bracket says about a part is no part
        if (list.length > 60) return null;
        const parts = list.filter((x) => x.kind === whole.kind && opened(text(list[0].end, x.start)) <= 0);
        // "16,000,000 shares: 14,200,000 shares and 820,000 options"
        if (thing !== null && !parts.every(same)) return null;
        if (!oneCurrency([whole, ...parts])) return null;
        if (parts.length < 2 || parts.length > 12 || parts.some((x) => x.value >= whole.value * 1.5)) return null;
        // the par value of a share is none of its parts
        const plain = thing === null ? bare(words) : words.replace(/[^,;]{0,40}\bper\s+share\b/gi, '');
        return noParts(plain) || COMPOSED.test(plain) || !LAST.test(text(parts.at(-2).end, parts.at(-1).start))
          ? null
          : parts;
      };
      const judge = function* (whole, parts, most) {
        const total = parts.reduce((v, x) => v + x.value, 0);
        // "expenses of $8,420,000: (a) wages of $1,290,000 and $2,470,000 (totaling $3,760,000); (b) ...": that is
        // their total
        const own = q.some((y) => y !== whole && !parts.includes(y) && y.kind === whole.kind && near(y.value, total));
        if (own || apart(total, whole.value, most)) return;
        const formula = parts.map((_, i) => letters[i]).join('+');
        const named = Object.fromEntries(parts.map((x, i) => [letters[i], x]));
        const fits = near(calculate(formula, named), whole.value);
        if (!fits && someOf(parts, whole, short)) return;
        remember(tally, file, b, whole);
        if (fits) tally.sums++;
        else yield sum(file, b, whole, formula, named, [], 'These are all the parts of the whole.');
      };
      for (const [i, x] of q.entries()) {
        const next = q[i + 1];
        if (next) {
          const gap = text(x.end, next.start);
          const made = COMPOSED.exec(gap);
          if (made && gap.length < 110 && !/[;:()]|\.\s/.test(gap.slice(0, made.index).replace(/^\s*\([^()]*\)/, ''))) {
            const parts = listOf(q.slice(i + 1), x, text(next.start, to));
            if (parts && !PARTLY.test(gap) && !goesOn(gap, text(from, to)))
              yield* judge(x, parts, ALL_OF_IT.test(made[0]) ? Infinity : 2);
            continue;
          }
          if (OPENS.test(gap)) {
            const shut = /\(\s*$/.test(gap) ? b.text.indexOf(')', next.start) : to;
            const inside = q.slice(i + 1).filter((y) => y.end <= shut);
            const parts = shut > 0 && shut <= to && inside.length > 1 && listOf(inside, x, text(next.start, shut));
            if (parts && parts.length === inside.filter((y) => y.kind === x.kind).length) {
              yield* judge(x, parts, 1.5);
              continue;
            }
          }
        }
        // the whole last
        if (i < 2) continue;
        const last = q[i - 1];
        const gap = text(last.end, x.start);
        if (
          !IN_TOTAL.test(gap) &&
          !(AFTER_TOTAL.test(text(x.end, to)) && /^[^;:()\d]{0,60},[^,;:()\d]{0,12}$/.test(gap))
        )
          continue;
        const list = q.slice(0, i);
        if (EXAMPLES.test(text(from, list[0].start))) continue;
        const parts = listOf(
          list,
          x,
          text(list[0].start, x.start).replace(/\bor\s+(?=\S+\s+(?:total|aggregate))/i, '')
        );
        if (!parts || parts.length !== list.length) continue;
        if (
          parts
            .slice(1)
            .some((y, k) => !COMMA.test(text(parts[k].end, y.start)) || /\btotal/i.test(text(parts[k].end, y.start)))
        )
          continue;
        yield* judge(x, parts, 2);
      }
    }
  }
}

const OWNS =
  '(?:owns?|holds?|has|have|gets?|receives?|retains?|keeps?|(?:is|are) entitled to|(?:will|shall) (?:own|hold|receive|get|have|retain|keep))(?: (?:the remaining|another|a further))? ';
const OWNER = "(?:(?!(?:and|while|whereas|of)\\b)[\\p{L}'\u2019.&-]+ ){1,6}";
const FIRST_OWNER = new RegExp(`(?:^|[,;:] ["\u201c]?| that )${OWNER}${OWNS}$`, 'iu');
const NEXT_OWNER = new RegExp(
  `^(?: of (?<whole>(?:(?!(?:and|while|whereas)\\b)[\\p{L}'\u2019-]+ ?){1,5}?))?(?:,|;)?(?: (?:and|while|whereas))? ${OWNER}${OWNS}$`,
  'iu'
);
const LAST_SHARE = /^(?: of (?<whole>(?:[\p{L}'\u2019-]+ ?){1,6}))?[.;]? ?$/u;
const SHARED = /\b(?:split|divided|shared|owned|held|allocated|distributed|apportioned)(?: as follows)?:? $/i;
const RECIPIENT = /^ (?:to|by|for) (?<who>(?:[\p{L}'\u2019.&-]+ ?){1,6}?)(?:, and |, | and |[.;]? ?$)/u;
const APART = /\b(?:which|turn|together|from|down|directly|indirectly|class|series|if|or|up|revised|changed)\b/i;

/** "Ann owns 60% and Bob owns 50% of the company": the shares of one whole come to more than all of it. */
export function* moreThanAll(file, files, tally) {
  for (const b of file.blocks) {
    if (b.cells || figuresOf(b).filter((x) => x.kind === 'percent').length < 2) continue;
    for (const [from, to] of sentences(b.text)) {
      const short = brief(file) || plain(b.text.slice(from, to));
      const { words: all, figures } = skeleton(b.text.slice(from, to));
      const words = short ? all.replace(/,? (?:so|together|giving|which means)\b[^<]*$/i, '') : all;
      const q = figures.filter((x) => x.kind === 'percent');
      if (q.length < 2 || q.length !== figures.length) continue;
      // the words before, between and after the shares
      const w = words.split(/<%\d+>/);
      const rest = w.slice(1).map((x, i, all) => (i < all.length - 1 ? NEXT_OWNER : LAST_SHARE).exec(x));
      const wholes = rest.map((m) => m?.groups.whole?.toLowerCase().trim());
      const owners =
        FIRST_OWNER.test(w[0]) &&
        rest.every(Boolean) &&
        new Set(wholes.filter(Boolean)).size <= 1 &&
        (short ? wholes.some(Boolean) : wholes.at(-1));
      const who = w.slice(1).map((x) => RECIPIENT.exec(x)?.groups.who.toLowerCase());
      const list = SHARED.test(w[0]) && who.every(Boolean) && new Set(who).size === who.length;
      if ((!owners && !list) || APART.test(words)) continue;
      remember(tally, file, b, { start: from + q[0].start });
      if (q.reduce((v, x) => v + x.lo, 0) <= 1) {
        tally.sums++;
        continue;
      }
      yield overWhole(file, b, q.map((x) => ({ ...x, start: x.start + from, end: x.end + from })));
    }
  }
}

/** Builds a doubt that some shares of one whole are more than all of it. */
export function overWhole(file, b, shares) {
  const seen = {};
  const figures = shares.map((x, i) => {
    const raw = x.raw.trim();
    const nth = (seen[raw] = (seen[raw] ?? -1) + 1);
    return [letters[i], { exhibit: 0, raw, ...(nth && { nth }) }];
  });
  const total = Math.round(shares.reduce((v, x) => v + x.value, 0) * 1e6) / 1e4;
  return {
    rule: 'over-whole',
    weight: 80,
    title: `${shares.map((x) => x.raw.trim()).join(' + ')} is ${total}%, more than the whole`,
    exhibits: [excerpt(file, b, shares[0].start, shares.at(-1).end, 90)],
    proof: { figures: Object.fromEntries(figures) },
    premise: 'These are shares of one whole, and none is part of another.',
    ask: 'Which share is wrong?'
  };
}
