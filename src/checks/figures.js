// Checks on figures inside one passage. None of them needs AI, and none needs an assumption about what the parties
// meant.
import { WORDS, DASH, wordsToNumber, nearNumberWord } from '../words.js';
import { quantities, upTo } from '../quantity.js';
import { excerpt } from '../excerpt.js';

const CUR = '(?:US\\$|U\\.S\\.\\s?\\$|C\\$|A\\$|HK\\$|\\$|€|£|¥|₹|Rs\\.?\\s?|(?:USD|EUR|GBP|INR)\\s?)?';
const UNIT =
  '(?:per\\s?cent|percentage\\s+points?|(?:united\\s+states\\s+|u\\.?s\\.?\\s+)?dollars?|pounds?(?:\\s+sterling)?|euros?|rupees|and\\s+(?:no|00|xx|zero)\\s*/\\s*(?:100|one\\s+hundred)(?:ths)?|business|calendar|consecutive|trading|working|full|additional|days?|weeks?|months?|years?|hours?|minutes?|shares?|units?)';
const PAIR = new RegExp(
  `(?<![\\p{L}\\p{N}])(?<w>${WORDS})(?<of>\\s+of\\s+(?:one|1)(?=\\s+per\\s?cent))?(?<u>(?:(?:\\s+|\\s*${DASH}\\s*)${UNIT}){0,4})\\s*\\(\\s*(?<d>${CUR}\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:%|per\\s?cent|thousand|million|billion|crore|lakh))?)(?:st|nd|rd|th)?(?<u2>(?:[\\s-]*${UNIT}){0,3})\\s*\\)`,
  'giu'
);

const STRUCK = /~~[^~]+~~|\[(?:deleted|struck|strikethrough)\b[^\]]*\]/gi;
const NUMBER_ENDS = new RegExp(`(?<![\\p{L}])(?:${WORDS})(?:\\s+and)?$`, 'iu');
const NUMBERS = new RegExp(`(?<![\\p{L}])${WORDS}(?![\\p{L}])`, 'giu');
const GLUED = new RegExp(`\\p{L}{3}(?:${WORDS})\\s+and$`, 'iu');
// "ARTICLE FIVE"
const HEADING =
  /\b(?:article|section|clause|part|chapter|schedule|exhibit|annex|appendix|phase|stage|tranche|level|tier|class|group|year|week|day|item|question)\s+\S+\s*$/i;
// What stands before the words when they are only the end of a longer number: "Nineteen/One Hundred", "seven hundred
// fiftieths of one percent".
const LONGER = new RegExp(
  `(?:(?<=[\\p{L}\\d)]\\s?)${DASH}|(?<=\\p{L})/|\\d|\\bpoint|(?:[\u00bc-\u00be\u2150-\u215e]|\\d\\s?(?:st|nd|rd|th)s?|\\d\\s?(?:st|nd|rd|th)?s?\\s*\\)|hal(?:f|ves)|thirds?|quarters?|fourths?|\\p{L}+(?:ths|nds)|fifth|eighth|tenth|hundredth|thousandth|millionth|\\d)\\s+of)\\s*$`,
  'iu'
);

const SHARE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?<w>${WORDS})\\s*\\(\\s*(?<d>\\d{1,2}\\s?/\\s?\\d{1,3})(?:st|nd|rd|th)?s?\\s*\\)`,
  'giu'
);
/** "one-half (1/3) of the estate". */
export function* sharesInWords(file, files, tally) {
  for (const b of file.blocks) {
    if (!/\(\s*\d{1,2}\s?\//.test(b.text)) continue;
    for (const m of b.text.matchAll(SHARE)) {
      const { w, d } = m.groups;
      const [said, [a, z]] = [wordsToNumber(w), d.split('/').map(Number)];
      // "nine (9/16)" is a number and a date or a size
      // "one-half (50/50)" is a split, not a fraction
      if (!(said > 0 && said < 1) || !(a < z) || LONGER.test(upTo(b.text, m.index))) continue;
      if (Math.abs(said - a / z) < 1e-6) {
        tally.words++;
        continue;
      }
      yield {
        rule: 'words-digits',
        weight: 95,
        title: `The words say ${w.toLowerCase().replace(/\s+/g, ' ')}, the digits say ${d}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
        proof: { figures: { w: { exhibit: 0, raw: w }, d: { exhibit: 0, raw: d } } },
        ask: 'Which one did the parties agree on? Many courts let the words win over the digits.'
      };
    }
  }
}

export function* wordsAgainstDigits(file, files, tally) {
  for (const [n, b] of file.blocks.entries())
    for (const m of b.text.matchAll(PAIR)) {
      const { w, u, d } = m.groups;
      const before = upTo(b.text, m.index, 2000);
      const after = b.text.slice(m.index + m[0].length);
      const time = (x) => /(day|week|month|year|hour|minute)/i.exec(x ?? '')?.[1].toLowerCase();
      // "five years and six months (5.5 years)"
      if (time(m.groups.u2) && time(u) && time(m.groups.u2) !== time(u)) continue;
      // "100,000 shares a year for three years (300,000 shares)"
      if (time(u) && m.groups.u2?.trim() && !time(m.groups.u2)) continue;
      // "in five to seven years ($1,800,000)"
      if ((time(u) || /\b(?:shares?|units?)\b/i.test(u)) && /[$€£¥₹]|\b(?:USD|EUR|GBP|INR|Rs)\b/i.test(d)) continue;
      // In a markup the number may begin before the struck-out text: "Two Hundred ~~Twelve Thousand ($212,000)~~
      // Forty-Two Thousand ($242,000)".
      const lead = before
        .replace(STRUCK, '')
        .replace(/<\/?[a-z][^<>]{0,30}>/gi, '')
        .replace(/[\s~*_[\]\u2010-\u2015-]+$/, '')
        .slice(-60);
      // also "[forty[five (45)]", "FOUR HUNDRED ----- TWENTY FIVE THOUSAND" and "addingfour and one-half"
      if (NUMBER_ENDS.test(lead) || GLUED.test(lead)) continue;
      // the number begins a line above, or before a page header
      if (
        /^[\W_]*(?:and\s+)?$/i.test(b.text.slice(0, m.index)) &&
        file.blocks
          .slice(Math.max(0, n - 3), n)
          .some(
            (x) =>
              NUMBER_ENDS.test(x.text.replace(/[\s\u2010-\u2015-]+$/, '').slice(-60)) &&
              !HEADING.test(x.text.slice(-40))
          )
      )
        continue;
      // "two-thirds (66.7%)"
      const said = wordsToNumber(w);
      const percent = /%|per\s?cent/i.test(d + m.groups.u2);
      const share = said < 1 && said > 0 && percent && new RegExp(`${DASH}|half`, 'i').test(w);
      // "less than one-fourth (23.3%)"
      if (
        percent &&
        said < 1 &&
        /\b(?:less|more|fewer|greater|higher|lower)\s+than\s+(?:an?\s+)?$|\b(?:over|under|above|below|nearly|almost|about|around|roughly|approximately|just|close\s+to)\s+(?:an?\s+)?$/i.test(
          before
        )
      )
        continue;
      if (!share && percent !== /per\s?cent/i.test(u)) continue; // "seventeen (20.2%)" is a count and its share
      // "the first (30) days" speaks of the first thirty
      if (
        /^(?:first|second|third|last)$/i.test(w) &&
        !/^\(\s*\d+\s*(?:st|nd|rd|th)/i.test(m[0].slice(m[0].indexOf('('))) &&
        /^\s*(?:\w+\s+)?(?:days|weeks|months|years|hours|shares|units|pages)\b/i.test((m.groups.u2 ?? '') + after)
      )
        continue;
      // "Second ($96,800,000): the remaining cash" counts the entries of a list, and "(2.2)" is the number of a clause
      if (
        /^(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)$/i.test(w) &&
        !/per\s?cent/i.test(u) &&
        /[$€£¥₹]|\b(?:USD|EUR|GBP|INR|Rs)\b|\d{4}|\d\.\d|%/i.test(d)
      )
        continue;
      if (/^(?:19|20)\d\d$/.test(d.trim()) && !(wordsToNumber(w) >= 1000)) continue; // "the first year (2025)"
      // part of a longer or misspelt number
      if (LONGER.test(before) || nearNumberWord(/([\p{L}]+)[\s-]*$/u.exec(before)?.[1] ?? '')) continue;
      const places = share
        ? 10 ** -(d.match(/\.(\d+)/)?.[1].length ?? 0)
        : 10 ** -(d.match(/\.(\d+)/)?.[1].length ?? 9) / 2;
      const digits =
        Number(d.replace(/[^\d.]/g, '')) *
        (
          { thousand: 1e3, million: 1e6, billion: 1e9, crore: 1e7, lakh: 1e5 }[/[a-z]+$/i.exec(d)?.[0].toLowerCase()] ??
          1
        );
      // "750.000" as written in much of Europe
      if (/^\D*\d{1,3}(?:\.\d{3})+$/.test(d.trim()) && Math.abs(said - Number(d.replace(/\D/g, ''))) < 0.5) {
        tally.words++;
        continue;
      }
      // A page number cuts the number in two: "two 9 and one-half percent (2.5%)".
      if (new RegExp(`(?<![\\p{L}])(?:${WORDS})\\s+\\d{1,3}\\s+(?:and\\s+)?$`, 'iu').test(before.slice(-60))) continue;
      // "Two Hundred [the header of the next page] and Fifty ($250.00)", "Two Dollars and Seventy Nine ($2.79)",
      // "Twelve Million Dollars Two Hundred Fifty Thousand ($12,250,000)".
      if (
        /\b(?:and|dollars?)\s+$/i.test(before) &&
        [...before.slice(-260).matchAll(NUMBERS)].some((x) =>
          [1, 0.01].some((k) => Math.abs(wordsToNumber(x[0]) + k * said - digits) < 1e-9 * digits))
      )
        continue;
      // Scans read "%" as "96", "$" as "5" and "\u00bd" as "2".
      const bare = d.replace(/[,\s]/g, '');
      const whole = Math.floor(said);
      if (
        (bare === `${said}96` && /^\s*per\s?cent/i.test(after)) ||
        (/dollars/i.test(u) && /^5\d/.test(bare) && Number(bare.slice(1)) === said) ||
        (said % 1 === 0.5 && [`${whole}2`, `${whole}12`].includes(bare))
      )
        continue;
      // "nearly eight (7.8)" rounds in words what the digits say in full. "seven quarters ($456,975)" is a period and
      // an amount.
      const step = said ? 10 ** Math.max(0, /0*$/.exec(String(Math.round(said)))[0].length) : 1;
      if (
        /\b(?:nearly|almost|about|around|approximately|roughly|some|just\s+(?:over|under)|close\s+to|more\s+than|over|under)\s+(?:an?\s+)?$/i.test(
          before
        ) &&
        said % 1 === 0 &&
        Math.abs(said - digits) < step / 2 &&
        digits % step
      )
        continue;
      if (/quarters?$/i.test(w) && digits >= 100 && !/dollars|pounds|euros|rupees/i.test(u)) continue;
      const runs = [
        w,
        ...(/\bone[\s-]+(?:hundredths|thousandths)$/i.test(w) ? [w.replace(/\s+one(?=[\s-]+\S+$)/i, '')] : [])
      ];
      const cut = new RegExp(`^.*?(?:\\s*,\\s*|\\s*${DASH}\\s*|\\s+)(?:and\\s+(?:a\\s+)?)?`);
      for (let s = w; cut.test(s);) {
        const n = s.replace(cut, '');
        if (n === s || !n) break;
        runs.push((s = n));
      }
      // "one-third (27,466,667)" gives the share and then the number
      if (said === null || (said < 1 && digits > 1 && !percent)) continue;
      if (
        runs.some((r) =>
          [1, 100, 0.01].some(
            (k) =>
              Math.abs((wordsToNumber(r) ?? NaN) * k - digits) <=
              Math.max(1e-6 * Math.max(1, digits), places < 1e-6 ? 0 : places)
          ))
      ) {
        tally.words++;
        continue;
      }
      if (/^\s*\(\s*\d/.test(after)) continue; // "three(1) (3)": the first bracket is a footnote mark
      // "(1) ... (2)" is a list
      if (digits === 1 && /\(\s*2\s*\)/.test(after) && !/^\s*(?:year|month|day|week|hour|business|share)/i.test(after))
        continue;
      const pct = /per\s?cent/i.test(u);
      const words = pct ? m[0].slice(0, m[0].search(/per\s?cent/i) + /per\s?cent/i.exec(m[0])[0].length) : w;
      const digitsRaw = d.trim();
      const which = `Which one is right, ${words.toLowerCase()} or ${digitsRaw}?`;
      yield {
        rule: 'words-digits',
        weight: 95,
        title: `The words say ${words.toLowerCase()}, the digits say ${digitsRaw}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
        proof: { figures: { w: { exhibit: 0, raw: words }, d: { exhibit: 0, raw: digitsRaw } } },
        ask: `${which} Many courts let the words win, but only a correction removes the doubt.`
      };
    }
}

// "At least 70% in amount and more than 50% in number" sets two lower limits. An upper one says "not more than", or
// stands behind "not less than ... or".
const RANGE =
  /\b(?:(?<not>not|no|neither)\s+(?:less|fewer)\s+than|at\s+least)\s+(?<a>[^.;]{1,60}?)\s*,?\s*(?:(?:and|but|or)\s+(?:(?:not|no)\s+(?:more|greater)\s+than|at\s+most)|(?<nor>nor|or)\s+(?:more|greater)\s+than)\s+(?<b>[^.;]{1,60})/gi;
export function* impossibleRanges(file) {
  for (const b of file.blocks)
    for (const m of b.text.matchAll(RANGE)) {
      if (m.groups.nor && !m.groups.not) continue;
      // two limits counted from two events
      if (/\b(?:prior|before|after|following|from|preceding|until)\b/i.test(m.groups.a)) continue;
      // "at least 75% cash and no more than 25% of securities"
      if (
        /\d[\d,.]*\s*(?:%|per\s?cent)?\s+(?!(?:calendar|business|trading|days?|weeks?|months?|years?|hours?|per\s?cent|percent|dollars|shares|units|of|in|and)\b)\p{L}+/iu.test(
          m.groups.a
        )
      )
        continue;
      const a = quantities(m.groups.a, { table: true }).at(-1);
      const z = quantities(m.groups.b, { table: true })[0];
      if (!a || !z || a.kind !== z.kind || a.kind === 'date' || a.lo <= z.hi || (a.unit && z.unit && a.unit !== z.unit))
        continue;
      yield {
        rule: 'empty-range',
        weight: 80,
        title: `No figure can be at least ${a.raw} and at most ${z.raw}`,
        exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
        proof: { figures: { min: { exhibit: 0, raw: a.raw }, max: { exhibit: 0, raw: z.raw } } },
        ask: 'Were the two limits swapped?'
      };
    }
}
