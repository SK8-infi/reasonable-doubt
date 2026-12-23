// Numbers written in words: "one hundred, twenty", "Two Hundred Fifty-Five Thousand", "one and one-half", "fifteenth".
// Anything that does not parse cleanly returns null, because a wrong reading here would become a false accusation.

const UNIT = Object.fromEntries(
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
    .split(' ')
    .map((w, i) => [w, i])
);
const TENS = Object.fromEntries(
  'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((w, i) => [w, (i + 2) * 10])
);
const SCALE = { thousand: 1e3, lakh: 1e5, lac: 1e5, million: 1e6, crore: 1e7, billion: 1e9, trillion: 1e12 };
const SPELL = {
  fourty: 'forty',
  ninty: 'ninety',
  ninteen: 'nineteen',
  tweleve: 'twelve',
  twelfe: 'twelve',
  fourtheen: 'fourteen',
  fiveteen: 'fifteen',
  eigth: 'eight',
  eightteen: 'eighteen',
  lakhs: 'lakh',
  crores: 'crore',
  millions: 'million'
};
const ORD = {
  first: 1, second: 2, third: 3, fifth: 5, eighth: 8, ninth: 9, twelfth: 12, twentieth: 20, thirtieth: 30, fortieth: 40,
  fiftieth: 50, sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90, hundredth: 100
};
for (const [w, v] of Object.entries(UNIT)) if (v && !Object.values(ORD).includes(v)) ORD[w + 'th'] = v;
const FRAC = {
  half: 1 / 2,
  halves: 1 / 2,
  third: 1 / 3,
  thirds: 1 / 3,
  quarter: 1 / 4,
  quarters: 1 / 4,
  fourth: 1 / 4,
  fourths: 1 / 4,
  fifth: 1 / 5,
  fifths: 1 / 5,
  eighth: 1 / 8,
  eighths: 1 / 8,
  tenth: 1 / 10,
  tenths: 1 / 10,
  hundredth: 1 / 100,
  hundredths: 1 / 100,
  thousandth: 1 / 1000,
  thousandths: 1 / 1000
};

const CARD = [...Object.keys(UNIT), ...Object.keys(TENS), 'hundred', ...Object.keys(SCALE), ...Object.keys(SPELL)];
const alt = (list) => [...new Set(list)].sort((a, b) => b.length - a.length).join('|');
export const DASH = '[-\\u00ad\\u00b7\\u2010-\\u2015\\u2212]'; // "Twenty\u00b7Five" is a scan of "Twenty-Five"
/**
 * Source of a regular expression that matches a run of number words, possibly with a fraction or an ordinal at the end.
 */
export const WORDS = `(?:${alt([...CARD, ...Object.keys(ORD), ...Object.keys(FRAC)])})(?:(?:\\s*,\\s*|\\s*${DASH}\\s*|\\s+)(?:and\\s+(?:a\\s+)?)?(?:${alt([...CARD, ...Object.keys(ORD), ...Object.keys(FRAC)])}))*`;

// "two and a half"
const split = (s) =>
  s.toLowerCase()
    .replace(new RegExp(DASH, 'g'), ' ')
    .replace(/,/g, ' ')
    .split(/\s+/)
    .filter((w) => w && w !== 'and')
    .map((w) => SPELL[w] ?? w)
    .flatMap((w, i, all) => (w !== 'a' ? [w] : i && all[i + 1] in FRAC ? ['one'] : []));

function cardinal(t) {
  let total = 0;
  let cur = 0;
  let last = Infinity;
  let seen = false;
  for (const w of t) {
    if (w in UNIT) {
      const v = UNIT[w];
      if (v === 0 ? t.length > 1 : cur % 100 !== 0 && !(v < 10 && cur % 10 === 0 && cur % 100 >= 20)) return null;
      cur += v;
    } else if (w in TENS) {
      if (cur % 100 !== 0) return null;
      cur += TENS[w];
    } else if (w === 'hundred') {
      if (cur > 99) return null;
      cur = (cur || 1) * 100;
    } else if (w in SCALE) {
      if (SCALE[w] >= last || (seen && !cur)) return null;
      last = SCALE[w];
      total += (cur || 1) * last;
      cur = 0;
    } else return null;
    seen = true;
  }
  return seen ? total + cur : null;
}

/** Value of a run of number words, or null when it is not one well-formed number. */
export function wordsToNumber(text) {
  const t = split(text);
  if (!t.length) return null;
  if ((t[0] === 'hundred' || t[0] in SCALE) && !/^\s*an?\s/i.test(text)) return null; // the "million" of "18.8 million"
  const end = t.at(-1);
  if (end in FRAC && t.length >= 2) {
    if (FRAC[end] <= 0.01) {
      const [, before, after] = /^(.*)\band\b(.*)$/is.exec(text) ?? []; // "forty and six-hundredths" is 40.06
      if (before !== undefined) {
        // "seventy one-hundredths"
        const unit = /\w\s+one\s*-\s*\w+\s*$/i.test(after) ? -2 : -1;
        const whole = cardinal(split(before));
        const part = /\w\s+one\s+\w+\s*$/i.test(after) ? null : cardinal(split(after).slice(0, unit));
        return whole === null || part === null || (whole % 100 === 0 && part >= 10) ? null : whole + part * FRAC[end];
      }
      const n = cardinal(t.slice(0, -1));
      return n ? n * FRAC[end] : null; // "twenty-five hundredths"
    }
    // "eleven and half percent"
    if (end === 'half' && /\band\s+half\s*$/i.test(text)) {
      const w = cardinal(t.slice(0, -1));
      return w === null ? null : w + 0.5;
    }
    const top = UNIT[t.at(-2)];
    const whole = t.slice(0, -2);
    if (top === undefined || top === 0) return null;
    if (!(end in ORD && top === 1 && whole.length && !/\band\s+(?:a|one)[\s\p{Pd}]+\p{L}+\s*$/iu.test(text))) {
      if (!whole.length) return top * FRAC[end];
      const w = cardinal(whole);
      return w === null || !/\band\b/i.test(text) ? null : w + top * FRAC[end];
    }
  }
  if (end in ORD) {
    if (t.length === 1) return ORD[end];
    const w = cardinal(t.slice(0, -1));
    return w === null || (ORD[end] < 10 ? w % 10 || w % 100 === 10 : ORD[end] < 100 ? w % 100 : w % 1000 > 9 || !w)
      ? null
      : ORD[end] === 100
        ? w * 100
        : w + ORD[end];
  }
  return cardinal(t);
}

/** True when a word looks like a misspelt number word, such as "thirthy" or "forth" in "forth-five". */
export function nearNumberWord(word) {
  const w = word.toLowerCase();
  if (w.length < 4 || w in UNIT || w in TENS || w in SCALE) return false;
  const all = [...Object.keys(UNIT), ...Object.keys(TENS), ...Object.keys(SCALE).filter((x) => x.length > 5)];
  // "OneThousand"
  if (
    all.some((x) => x.length > 2 && w.startsWith(x) && (w.slice(x.length) in SCALE || w.slice(x.length) === 'hundred'))
  )
    return true;
  return all.some((x) => x.length >= 4 && x[0] === w[0] && distance(w, x) <= (x.length > 5 ? 2 : 1));
}

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
