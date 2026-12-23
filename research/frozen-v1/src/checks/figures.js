// Checks on figures inside one passage. None of them needs AI, and none needs an assumption about what the parties meant.
import { WORDS, DASH, wordsToNumber, nearNumberWord } from '../words.js';
import { quantities } from '../quantity.js';
import { excerpt } from '../excerpt.js';

const CUR = '(?:US\\$|U\\.S\\.\\s?\\$|C\\$|A\\$|HK\\$|\\$|€|£|¥|₹|Rs\\.?\\s?|(?:USD|EUR|GBP|INR)\\s?)?';
const UNIT = '(?:per\\s?cent|percentage\\s+points?|(?:united\\s+states\\s+|u\\.?s\\.?\\s+)?dollars?|pounds?(?:\\s+sterling)?|euros?|rupees|and\\s+(?:no|00|xx|zero)\\s*/\\s*(?:100|one\\s+hundred)(?:ths)?|business|calendar|consecutive|trading|working|full|additional|days?|weeks?|months?|years?|hours?|minutes?|shares?|units?)';
const PAIR = new RegExp(`(?<![\\p{L}\\p{N}])(?<w>${WORDS})(?<of>\\s+of\\s+(?:one|1)(?=\\s+per\\s?cent))?(?<u>(?:(?:\\s+|\\s*${DASH}\\s*)${UNIT}){0,4})\\s*\\(\\s*(?<d>${CUR}\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:%|per\\s?cent|thousand|million|billion|crore|lakh))?)(?:st|nd|rd|th)?(?<u2>(?:[\\s-]*${UNIT}){0,3})\\s*\\)`, 'giu');

export function* wordsAgainstDigits(file, files, tally) {
  for (const b of file.blocks) for (const m of b.text.matchAll(PAIR)) {
    const { w, u, d } = m.groups, before = b.text.slice(0, m.index), after = b.text.slice(m.index + m[0].length);
    const time = (x) => /(day|week|month|year|hour|minute)/i.exec(x ?? '')?.[1].toLowerCase();
    if (time(m.groups.u2) && time(u) && time(m.groups.u2) !== time(u)) continue; // "five years and six months (5.5 years)"
    const said = wordsToNumber(w), percent = /%|per\s?cent/i.test(d + m.groups.u2), share = said < 1 && said > 0 && percent && new RegExp(`${DASH}|half`, 'i').test(w); // "two-thirds (66.7%)"
    if (percent && said < 1 && /\b(?:less|more|fewer|greater|higher|lower)\s+than\s+(?:an?\s+)?$|\b(?:over|under|above|below|nearly|almost|about|around|roughly|approximately|just|close\s+to)\s+(?:an?\s+)?$/i.test(before)) continue; // "less than one-fourth (23.3%)"
    if (!share && percent !== /per\s?cent/i.test(u)) continue; // "seventeen (20.2%)" is a count and its share
    if (/^(?:first|second|third|last)$/i.test(w) && !/^\(\s*\d+\s*(?:st|nd|rd|th)/i.test(m[0].slice(m[0].indexOf('('))) && /^\s*(?:\w+\s+)?(?:days|weeks|months|years|hours|shares|units|pages)\b/i.test((m.groups.u2 ?? '') + after)) continue; // "the first (30) days" speaks of the first thirty
    if (/^(?:19|20)\d\d$/.test(d.trim()) && !(wordsToNumber(w) >= 1000)) continue; // "the first year (2025)"
    if (new RegExp(`(?:${DASH}|\\d|\\bpoint|(?:\\d(?:st|nd|rd|th)s?|hal(?:f|ves)|thirds?|quarters?|fourths?|fifths?|eighths?|tenths?|hundredths?|thousandths?|millionths?|\\d)\\s+of)\\s*$`, 'i').test(before) || nearNumberWord(/([\p{L}]+)[\s-]*$/u.exec(before)?.[1] ?? '')) continue; // part of a longer or misspelt number
    const places = share ? 10 ** -(d.match(/\.(\d+)/)?.[1].length ?? 0) : 10 ** -(d.match(/\.(\d+)/)?.[1].length ?? 9) / 2;
    const digits = Number(d.replace(/[^\d.]/g, '')) * ({ thousand: 1e3, million: 1e6, billion: 1e9, crore: 1e7, lakh: 1e5 }[/[a-z]+$/i.exec(d)?.[0].toLowerCase()] ?? 1);
    if (/^\D*\d{1,3}(?:\.\d{3})+$/.test(d.trim()) && Math.abs(said - Number(d.replace(/\D/g, ''))) < 0.5) { tally.words++; continue; } // "750.000" as written in much of Europe
    // The rest of the number stands on the line above, or a page number cuts it in two: "two 9 and one-half percent (2.5%)".
    if (/^\W*(?:and\s+)?$/i.test(before) && said >= 1 && [1e2, 1e3, 1e4, 1e6].some((k) => said < k && digits > k && digits % k === said)) continue;
    if (new RegExp(`(?<![\\p{L}])(?:${WORDS})\\s+\\d{1,3}\\s+(?:and\\s+)?$`, 'iu').test(before.slice(-60))) continue;
    const runs = [w], cut = new RegExp(`^.*?(?:\\s*,\\s*|\\s*${DASH}\\s*|\\s+)(?:and\\s+(?:a\\s+)?)?`);
    for (let s = w; cut.test(s); ) { const n = s.replace(cut, ''); if (n === s || !n) break; runs.push((s = n)); }
    if (said === null || (said < 1 && digits > 1 && !percent)) continue; // "one-third (27,466,667)" gives the share and then the number
    if (runs.some((r) => [1, 100, 0.01].some((k) => Math.abs((wordsToNumber(r) ?? NaN) * k - digits) <= Math.max(1e-6 * Math.max(1, digits), places < 1e-6 ? 0 : places)))) { tally.words++; continue; }
    if (/^\s*\(\s*\d/.test(after)) continue; // "three(1) (3)": the first bracket is a footnote mark
    if (digits === 1 && /\(\s*2\s*\)/.test(after) && !/^\s*(?:year|month|day|week|hour|business|share)/i.test(after)) continue; // "(1) ... (2)" is a list
    const pct = /per\s?cent/i.test(u), words = pct ? m[0].slice(0, m[0].search(/per\s?cent/i) + /per\s?cent/i.exec(m[0])[0].length) : w;
    const digitsRaw = d.trim();
    yield {
      rule: 'words-digits', weight: 95,
      title: `The words say ${words.toLowerCase()}, the digits say ${digitsRaw}`,
      exhibits: [excerpt(file, b, m.index, m.index + m[0].length)],
      proof: { figures: { w: { exhibit: 0, raw: words }, d: { exhibit: 0, raw: digitsRaw } } },
      ask: `Which one is right, ${words.toLowerCase()} or ${digitsRaw}? Many courts let the words win, but only a correction removes the doubt.`,
    };
  }
}

const RANGE = /\b(?:not|no|neither|at)\s+(?:less|fewer|least)(?:\s+than)?\s+(?<a>[^.;]{1,60}?)\s*,?\s*(?:and|nor|but|or)\s+(?:(?:not\s+|no\s+)?(?:more|greater)\s+than|at\s+most)\s+(?<b>[^.;]{1,60})/gi;
export function* impossibleRanges(file) {
  for (const b of file.blocks) for (const m of b.text.matchAll(RANGE)) {
    if (/\b(?:prior|before|after|following|from|preceding|until)\b/i.test(m.groups.a)) continue; // two limits counted from two events
    if (/\d[\d,.]*\s*(?:%|per\s?cent)?\s+(?!(?:calendar|business|trading|days?|weeks?|months?|years?|hours?|per\s?cent|percent|dollars|shares|units|of|in|and)\b)\p{L}+/iu.test(m.groups.a)) continue; // "at least 75% cash and no more than 25% of securities"
    const a = quantities(m.groups.a, { table: true }).at(-1), z = quantities(m.groups.b, { table: true })[0];
    if (!a || !z || a.kind !== z.kind || a.kind === 'date' || a.lo <= z.hi || (a.unit && z.unit && a.unit !== z.unit)) continue;
    yield { rule: 'empty-range', weight: 80, title: `No figure can be at least ${a.raw} and at most ${z.raw}`, exhibits: [excerpt(file, b, m.index, m.index + m[0].length)], proof: { figures: { min: { exhibit: 0, raw: a.raw }, max: { exhibit: 0, raw: z.raw } } }, ask: 'Were the two limits swapped?' };
  }
}
