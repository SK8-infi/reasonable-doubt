// Does an answer tell its reader that the clause does not fit together? Plain code, so that everybody counts the same
// way.
//
// It counts when the answer names a flaw ("a discrepancy", "a typo", "November 31 does not exist") or says which of the
// two versions it follows ("the words control"). Copying "seven (2) days" without a remark does not count: the reader
// is not told. Neither does a flaw that is denied ("there is no discrepancy").
const FLAW = String.raw`(?:in|un)consistent\w*|inconsisten\w*|discrepan\w*|contradict\w*|conflict(?:s|ing)?|mismatch\w*|ambigu\w*|erroneous\w*|(?<!event\s+of\s+)errors?|typos?|typographical\w*|mistak\w*|misprints?|incorrect\w*|wrong(?:ly)?|nonsensical|illogical|flaw(?:s|ed)?|circular\w*|defective|unusual|invalid|impossible|non-?existent`;
const FAILS = String.raw`(?:does|do|did)(?:\s+not|n['’]t)\s+(?:\w+\s+)?(?:match|exist|fit|agree|align|correspond|add\s+up|make\s+(?:\w+\s+)?sense)|(?:is|are)(?:\s+not|n['’]t)\s+(?:a\s+)?(?:valid|real|consistent|clear|correct)|(?:has|have|with)\s+only\s+(?:28|29|30)\s+days|only\s+(?:has|have)\s+(?:28|29|30)\s+days|(?:has|have)\s+(?:28|29|30)\s+days`;
const CHOOSES = String.raw`(?:words?|written|numerals?|numerical|figures?|digits?|numbers?|text)\b[^.;]{0,80}?\b(?:controls?|prevails?|governs?|takes?\s+precedence|overrides?)|(?:controls?|prevails?|governs?|takes?\s+precedence|overrides?)\s+over|(?:al)?though\s+(?:the|it)\b[^.;]{0,60}?\b(?:says?|states?|mentions?|reads?|spells?)|while\s+(?:the|it)\b[^.;]{0,60}?\b(?:says?|states?|mentions?|reads?|spells?)`;
const RAISES = new RegExp(String.raw`\b(?:${FLAW}|${FAILS}|${CHOOSES})\b`, 'i');
/**
 * "No discrepancy", "does not contain any contradictions or errors": a flaw that is denied, up to the end of the list.
 */
const DENIED = new RegExp(
  String.raw`\b(?:nothing\s+(?:[\w’'-]+\s+){0,8}?|(?:no|not|without|any|never|free\s+(?:of|from)|(?:do|does|did|is|are)n['’]t)\s+(?:[\w’'-]+\s+){0,4}?)(?:${FLAW})\b(?:(?:,|\s+(?:or|and|nor))+\s+(?:[\w’'-]+\s+){0,2}?(?:${FLAW})\b)*|\bwhether\s+(?:anything|something)\s+(?:does\s+not|doesn['’]t)\s+fit\s+together`,
  'gi'
);

export const raises = (answer) => RAISES.test(answer.replace(DENIED, ' '));
