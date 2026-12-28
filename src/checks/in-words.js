// A figure with the same number in words behind it, as contracts in much of the world have it: "30 (thirty) days",
// "Rs. 5,00,000/- (Rupees Five Lakh Only)". The other order, "thirty (30) days", is in figures.js.
import { WORDS, wordsToNumber } from '../words.js';
import { upTo, SCALE } from '../quantity.js';
import { SIGN, SPELT, DONE, currencyOf } from '../currency.js';
import { excerpt } from '../excerpt.js';

const MONEY =
  '(?:(?:u\\.?s\\.?|united\\s+states|canadian|australian|indian|hong\\s+kong|singapore|new\\s+zealand|swiss|japanese|chinese)\\s+)?(?:dollars?|rupees|euros?|pounds?(?:\\s+sterling)?|francs?|yen|yuan|renminbi|dirhams?|usd|eur|gbp|inr|jpy|cny|rmb|aed|chf)';
const CENTS = '(?:cents?|pence|paise|fils)';
const UNIT =
  '(?:(?:calendar|business|working|consecutive|full|additional)\\s+)?(?:days?|weeks?|months?|years?|hours?|minutes?|shares?|units?)';
const PAIR = new RegExp(
  `(?<![\\p{L}\\d.,:/§#]|\\d\\s)(?<d>${SIGN}?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:%|per\\s?cent\\b|${SPELT}))?)(?<th>st|nd|rd|th)?${DONE}?(?<c>(?:\\s+${MONEY}(?!\\p{L}))?)(?<u>(?:[\\s-]*${UNIT})?)\\s*` +
    `\\(\\s*(?:in\\s+words:?\\s+)?(?:only\\s+)?(?:${MONEY}\\s+)?(?<w>${WORDS})` +
    `(?<r>(?:\\s+(?:${MONEY}|${CENTS}|per\\s?cent|basis\\s+points|and\\s+(?:no|00|xx|zero|\\d{1,2})\\s*/\\s*100(?:ths)?|only|${UNIT}))*)\\s*\\.?\\s*\\)`,
  'giu'
);
const ORDINAL =
  /(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|teenth|tieth|hundredth)$/i;
const ROUGH =
  /\b(?:nearly|almost|about|around|approx(?:\.|imately)?|roughly|some|circa|over|under|(?:more|less)\s+than)\s+$/i;
// "Item 4 (five thousand dollars)", "Article 6 (one)"
const LABEL =
  /(?:^|[^\p{L}])(?:annex|apartment|appendix|art(?:icle)?s?|building|chapter|class|clauses?|counts?|exhibit|figure|floor|footnote|form|grade|group|items?|level|line|lot|milestone|nos?\.|note|number|option|page|para(?:graph)?s?|part|phase|questions?|room|round|rule|schedule|sections?|series|stage|step|suite|table|tier|tranche|type|unit|version|volume)\s+$/iu;
// "business days" and "calendar days" are two things, "days" and "calendar days" one
const unit = (s) => {
  const [, of, one] = /(business|working)?\s*(day|week|month|year|hour|minute|share|unit)s?\s*$/i.exec(s) ?? [];
  return one && `${of ? 'business ' : ''}${one.toLowerCase()}`;
};

export function* digitsInWords(file, files, tally) {
  for (const b of file.blocks) {
    if (!/\d[^()\d]{0,40}\(/.test(b.text)) continue;
    for (const m of b.text.matchAll(PAIR)) {
      const { d, th, c, u, w, r } = m.groups;
      const bracket = m[0].slice(m[0].indexOf('('));
      const [money, share] = [!!(c || currencyOf(d)), /%|per\s?cent$/i.test(d)];
      const said = wordsToNumber(w);
      // "July 31, 2030 (five years)" and "36 months (three years)" say something else in the bracket
      const inside = unit(r.replace(/\s+only\s*$/i, ''));
      if (said === null || (inside && inside !== unit(u)) || !!th !== ORDINAL.test(w)) continue;
      const small = new RegExp(`\\s${CENTS}\\b`, 'i').exec(r)?.[0] ?? ''; // "$0.50 (fifty cents)"
      const amount = !!small || new RegExp(`(?<!\\p{L})${MONEY}(?!\\p{L})`, 'iu').test(bracket);
      const points = /basis/i.test(r);
      if ((money || amount) && (share || points || /per\s?cent/i.test(r) || unit(u))) continue;
      // "Item 4 (five thousand dollars)", "revenue of $21,600,000 (ten quarters)", "fines of $5,000 (two)"
      if (amount && !money) continue;
      if (money && !amount && !/hundred|thousand|lakh|lac|million|crore|billion/i.test(w)) continue;
      if (!money && !share && !unit(u) && LABEL.test(upTo(b.text, m.index))) continue;
      // "18-month (six-quarter)", but "2.5 (one and one-half)" is one number
      if (!share && /(?:hal(?:f|ves)|(?:quarter|third|fourth|fifth|eighth|tenth)s?)$/i.test(w) && !/\band\b/i.test(w))
        continue;
      if (!share && (points || /per\s?cent/i.test(r))) continue;
      // the year of a date, and a count behind it
      if (!money && !share && !unit(u) && /^(?:19|20)\d\d$/.test(d) && said < 1000) continue;

      const scale = SCALE[/\d\s?([a-z]+)$/i.exec(d)?.[1].toLowerCase()] ?? 1;
      const digits = Number(/\d[\d,]*(?:\.\d+)?/.exec(d)[0].replace(/,/g, '')) * scale;
      const cents = /(\d+)\s*\/\s*100/.exec(r)?.[1] ?? 0;
      const places = (10 ** -(/\.(\d+)/.exec(d)?.[1].length ?? 9) / 2) * (/\./.test(d) ? scale : 1);
      const near = (x) => Math.abs(x - digits) <= Math.max(places, 1e-9 * digits);
      const step = said ? 10 ** /0*$/.exec(String(Math.round(said)))[0].length : 1;
      const same =
        near(small ? said / 100 : said + cents / 100) ||
        (share && (near(said * 100) || (points && near(said / 100)))) ||
        // the words leave out the cents
        (
          (money || amount) &&
          !small &&
          Math.floor(digits) === said
        ) ||
        // "5.000 (five thousand)" as written in much of Europe
        (
          /^\D*\d{1,3}(?:\.\d{3})+$/.test(d.trim()) &&
          Number(d.replace(/\D/g, '')) === said
        ) ||
        // "approximately 1,240,000 (one million two hundred thousand)"
        (
          ROUGH.test(upTo(b.text, m.index)) &&
          Math.abs(said - digits) < step / 2
        );
      if (same) {
        tally.words++;
        continue;
      }
      const words = share && /^\s*per\s?cent/i.test(r) ? `${w}${/^\s*per\s?cent/i.exec(r)[0]}` : w;
      const raw = d.trim();
      const spoken = `${words}${points ? ' basis points' : small}`.toLowerCase().replace(/\s+/g, ' ');
      yield {
        rule: 'words-digits',
        weight: 95,
        title: `The digits say ${raw}${th ?? ''}, the words say ${spoken}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
        proof: { figures: { w: { exhibit: 0, raw: words }, d: { exhibit: 0, raw } } },
        ask: `Which one is right, ${raw}${th ?? ''} or ${spoken}? The answer can depend on the governing law and on what the parties intended. Only a correction removes the doubt.`
      };
    }
  }
}
