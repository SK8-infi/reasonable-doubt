// One line of a list: a name and its amount, as in "Rent: $2,000", "- Parking - $300" or "**Total** ..... $2,300".
import { SIGN, LARGER, DONE } from './currency.js';

const LONGEST = 160; // characters
// the bullet, the number or the bold type before a line
const MARK =
  /^[\s>*_#\u2010-\u2015\u2022\u2023\u2500-\u257f\u25aa\u25cb\u25cf\u25e6-]*(?:\(?(?:\d{1,2}|[a-z]|[ivx]{1,4})[.)]\s+)?[*_\s]*/iu;
// what stands between the two: a colon, a dash, dots, wide space, or nothing but the sign of the amount
const BETWEEN = new RegExp(
  `[*_]*\\s*[:=][\\s*_]*|\\s*\\.{3,}[\\s*_]*|\\s+[\\u2010-\\u2015-]\\s+[*_]*|\\t+|\\s{2,}|\\s+[*_]*(?=-?${SIGN}\\d)`,
  'gu'
);
const AMOUNT = new RegExp(
  `^[-\\u2212(]{0,2}\\s?${SIGN}?\\s?[-\\u2212]?\\d[\\d.,]*(?:\\s?${LARGER})?\\)?${DONE}?(?:\\s(?:[A-Z]{3}|dollars|euros?|pounds|rupees))?$`,
  'u'
);
// also "2024" and "Q3 2024", for the lines of a list of years
const NAME = /\p{L}{2}|^(?=.)(?:(?:Q[1-4]|H[12]),?\s*)?(?:(?:19|20)\d\d)?$/iu;
// "$300 (two trips)", while "($300)" is the amount itself
const NOTE = /(?<=[^*_\s])[*_]*\s*\([^()]*\)$/;
// "The rent is $2,000" and "Payment of $2,000" are no names
const OPEN =
  /\b(?:is|are|was|were|be|been|has|have|had|will|shall|must|may|can|paid|pays?|costs?|and|or|of|to|than|by|in|on|at|for|from|with|about|approximately|the|an?|per|over|under|up|plus|minus|only|exceeds?|exceeding|equals?|totals?|totaling|least|most|another|additional)$/i;

/** Whether a line may be a heading among such lines: short, without a figure, and no sentence. */
export const heads = (line) => !!line.trim() && line.length <= 80 && !/\d|[.!?;,]\s*$/.test(line);

/** The name and the amount of a line, with the mark before it and the note in brackets behind it, or null. */
export function entry(line) {
  if (line.length > LONGEST) return null;
  const lead = MARK.exec(line)[0].length;
  for (const m of line.slice(lead).matchAll(BETWEEN)) {
    const name = line.slice(lead, lead + m.index).replace(/[*_\s]+$/, '');
    if (!NAME.test(name)) continue;
    if (/[.!?;]\s|[\u2022|]/.test(name)) return null;
    const at = lead + m.index + m[0].length;
    const amount = line.slice(at).replace(/[*_.;,\s]+$/, '');
    if (!AMOUNT.test(amount.replace(NOTE, ''))) continue;
    // without a mark between them only a short name is a name
    if (
      /^\s+[*_]*$/.test(m[0]) &&
      !/\t|\s{2}/.test(m[0]) &&
      (/^totals?$/i.test(name) ? false : OPEN.test(name) || name.split(/\s+/).length > 5)
    )
      return null;
    return { name, amount, mark: line.slice(0, lead), note: NOTE.exec(amount)?.[0] ?? '' };
  }
  return null;
}
