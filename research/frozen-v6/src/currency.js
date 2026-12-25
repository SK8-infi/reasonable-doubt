// The currencies that the checks know: how each one is written in front of a figure, and how a result is shown in it.

const KNOWN = [
  // code, the sign in front of a result, the ways to write it
  ['HKD', 'HK$', 'HK\\$', 'HKD'],
  ['CAD', 'C$', 'C(?:DN)?\\$', 'CAD'],
  ['AUD', 'A$', 'AU?\\$', 'AUD'],
  ['SGD', 'S$', 'S\\$', 'SGD'],
  ['NZD', 'NZ$', 'NZ\\$', 'NZD'],
  ['USD', '$', 'US\\$|U\\.S\\.\\s?\\$|\\$', 'USD'],
  ['EUR', '€', '€', 'EUR'],
  ['GBP', '£', '£', 'GBP'],
  ['INR', '₹', '₹', 'Rs[. ]?|INR|Rupees'],
  ['JPY', '¥', '¥', 'JPY'],
  ['CNY', 'RMB ', '', 'RMB|CNY'],
  ['AED', 'AED ', '', 'AED'],
  ['CHF', 'CHF ', '', 'CHF']
];
/**
 * The words behind a figure that make it larger. "Cr" and "L" mean crore and lakh only behind an amount in rupees:
 * elsewhere they are a credit and litres.
 */
const RUPEES = '(?<=(?:₹|(?<![A-Za-z])(?:Rs\\.?|INR))[^\\S\\n]?[\\d,.]+[^\\S\\n]?)';
export const SPELT = `(?:thousand|million|billion|trillion|crores?|lakhs?|lacs?)\\b|${RUPEES}(?:Cr|L)(?![A-Za-z\\d])`;
export const LARGER = `${SPELT}|(?:mm|bn)\\b|[KMB](?![A-Za-z])`;
/** "Rs. 5,00,000/-": nothing follows. */
export const DONE = '(?:[^\\S\\n]?/-(?![\\dA-Za-z]))';
const ENDINGS = new RegExp(`(?<=\\d)${DONE}`, 'g');
/** Words without the "/-" behind their amounts. */
export const bare = (words) => words.replace(ENDINGS, '');
const signs = KNOWN.map((k) => k[2]).filter(Boolean).join('|');
const words = KNOWN.map((k) => k[3]).join('|');
/**
 * Source of a regular expression for the sign in front of an amount, with the space that may follow it: "₹ 5,00,000".
 */
export const SIGN = `(?:(?:${signs}|(?<![A-Za-z])(?:${words}))[^\\S\\n]?)`;

/** The text without the full stop of "Rs.", which ends no sentence. Every place stays where it was. */
export const flat = (text) => (text.includes('s.') ? text.replace(/\b(Rs)\.(?=\s?\d)/gi, '$1 ') : text);

const AT_START = KNOWN.map(([code, , sign, word]) => [
  code,
  new RegExp(`^\\s*(?:${[sign, word].filter(Boolean).join('|')})`, 'i')
]);
/** The code of the currency that an amount names, such as "USD" for "$5" and "US$ 5", or undefined. */
export const currencyOf = (raw) => AT_START.find(([, re]) => re.test(raw))?.[0];

/**
 * The sign and the grouping for a result that stands beside an amount from the page: ["₹", "en-IN"] beside
 * "Rs. 19,00,000".
 */
export function styleOf(like) {
  const code = currencyOf(like);
  const grouping = /\d,\d\d,\d{3}/.test(like)
    ? 'en-IN'
    : code !== 'INR' || /\d,\d{3},\d{3}|\d\s?(?:[KMB]\b|mm\b|bn\b|[mb]illion)/.test(like)
      ? 'en-US'
      : 'en-IN';
  return [KNOWN.find((k) => k[0] === code)?.[1] ?? '$', grouping];
}
