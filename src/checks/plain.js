// The parts and the shares of a whole in plain sentences: "The board has seven members: three from A, two from B and
// one independent." Small numbers count here, too, because such a sentence explains itself.
import { measured, near } from '../units.js';
import { brief, plain, paragraphs, cut, calculate, apart, oneCurrency, sum, known } from './passage.js';
import { overWhole, noParts, goesOn } from './parts.js';

export const LONGEST = 260; // characters
// words that leave room for another figure
export const UNSURE =
  /\b(?:e\.g|for\s+(?:example|instance)|such\s+as|about|approximately|roughly|around|nearly|almost|over|under|more\s+than|less\s+than|at\s+least|at\s+most|up\s+to|between|average|estimated?|maximum|minimum|or\s+more|capped?|except|excluding|unless|if|either|whichever|respectively|compound\w*|adjusted|net|gross|including|includes?|some|other|others|another|several|also|greater|lesser|higher|lower|larger|smaller|exceed\w*|excess|primarily|mainly|largely|principally|mostly|chiefly|partly|notably|not)\b|\bplus\s+(?:(?:an?|any|the|some|all)\s+)?(?!(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|another)\b)[a-z]/i;

// the sentences of a short text end also after "in Q2." and "Total: 5?"
export const ENDS =
  /(?<=[\p{L}\d)\]"\u201d%]{2})(?<!\b(?:No|Mr|Mrs|Ms|Dr|Inc|Ltd|Co|Corp|St|vs|U\.S))[.;!?](?=[*_]*\s+["\u201c(*_]*[\p{Lu}(])/gu;
// a colon may stand before the list
const readable = (file, text) => text.length <= LONGEST && (brief(file) || plain(text.replace(/:(?=\s)/, '')));
// what one of the two checks below has to find in a paragraph
const WORTH =
  /\b(?:consist|compris|compos|made\s+up|divided|split|broken\s+down|namely)|:\s[^.:]*\b(?:and|plus|&)\s|(?:%|per\s?cent)[^]*?(?:%|per\s?cent)/i;
const read = new WeakMap();
/** The paragraphs with sentences that can be read on their own, and the figures of these. Two checks ask for them. */
function short(file) {
  if (!read.has(file)) {
    const worth = paragraphs(file).filter((b) => brief(file) || WORTH.test(b.text));
    const all = worth.map((b) => {
      const own = cut(b.text, ENDS).filter(([from, to]) => readable(file, b.text.slice(from, to)));
      const figures = own.length ? measured(b.text) : [];
      const inside = ([from, to]) => figures.filter((q) => q.start >= from && q.end <= to);
      return { b, sentences: own.map((s) => [...s, inside(s)]) };
    });
    read.set(file, all.filter((x) => x.sentences.length));
  }
  return read.get(file);
}
const LETTERS = 'bcdefghijklm'.split('');
const MADE_OF =
  /^[^.;:<>()\d]{0,60}?(?:(?::\s|\u2014|\()\s*(?:the\s+)?|\b(?:consist(?:s|ed|ing)?\s+of|(?:made\s+up|composed|comprised)\s+of|compris(?:es|ed|ing)|(?:divided|split|broken\s+down)\s+(?:into|between|among|as\s+follows:?)|namely|i\.e\.,?)\s[^.,;:()\d]{0,30})$/i;
const LABEL =
  /\b(?:tier|phase|section|no\.?|level|class|series|line|item|type|step|exhibit|part|article|clause|schedule|option|version|stage|lot|group|zone|category|round|form|chapter|table|page|paragraph|note|site|building|unit|room|floor|suite|day|week|month|year)\s*#?$/i;
/** Where the bracket closes that is open at `at`, if it was opened after `from`. */
function closing(t, from, at) {
  const opened = /\([^()]*$/.exec(t.slice(from, at));
  const end = opened ? t.indexOf(')', at) : -1;
  return end < 0 ? undefined : end;
}
/** "The board has seven members: three from A, two from B and one independent." Small numbers count here, too. */
export function* plainParts(file, files, tally) {
  for (const { b, sentences } of short(file))
    for (const [from, to, all] of sentences) {
      if (all.length < 3 || all.length > 10) continue;
      const x = all[0];
      const gap = b.text.slice(x.end, all[1].start);
      if (!MADE_OF.test(gap) || x.kind === 'percent' || !oneCurrency(all) || goesOn(gap, b.text.slice(from, to)))
        continue;
      const shut = closing(b.text, x.end, all[1].start) ?? closing(b.text, from, x.start) ?? to;
      // "three independent claims (Claims 1, 7 and 15)": a bracket within the list tells more about one of the parts
      const parts = all.slice(1).filter((q) => q.end <= shut && !(closing(b.text, all[1].start, q.start) < shut));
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
      // "two Series B designees, one Series A designee, the CEO, and one independent": the CEO is one more
      if (words.slice(1).some((w) => /,[^,]*\p{L}[^,]*(?:,|\s(?:and|plus)\s)/u.test(w))) continue;
      const formula = parts.map((_, i) => LETTERS[i]).join('+');
      const named = Object.fromEntries(parts.map((q, i) => [LETTERS[i], q]));
      const value = calculate(formula, named);
      if (near(value, x.value)) tally.sums++;
      // "at two strengths: 5 mg and 15 mg", "$34,000 each ($102,000 to the children and $238,000 to the others)"
      else if (x.value === parts.length || parts.some((q) => q.value > x.value)) continue;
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
export function* plainShares(file, files, tally) {
  for (const { b, sentences } of short(file))
    for (const [from, to, all] of sentences) {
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
      // "covered at 60% of the salary" and "100% for one, 51% for the other" are rates
      if (q.some((x) => x.value >= 1) || before.every((s) => /\bat\s*$/i.test(s))) continue;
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
