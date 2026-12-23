// The two questions for the second and the third reader. Neither contains a label, a note or a grade of ours.
//
//   findQuestion(doubt, files)        is this find in the papers a real contradiction?
//   outcomeQuestion(error, works)     what does the finished work do with this contradiction?
//
// `files` and `works` are what `read` or `fromText` returns.

const LIMIT = 45000; // characters of a document; a longer one is shown around the lines in question
const WORK = 24000; // characters of the finished work

const flat = (s, length) => s.replace(/\s+/g, ' ').slice(0, length);
const quoted = (exhibits, count, length) =>
  exhibits.slice(0, count).map((e) => `${e.file}, ${e.at}: ${flat(e.quote, length)}`).join('\n');

// ---- 1. a find in the papers

/** The document as the reader gets it: whole, or the lines in question with as much around them as fits. */
function shown(file, exhibits) {
  const lines = file.blocks.map((b) => `[${b.at}] ${b.text}`);
  const all = lines.join('\n');
  if (all.length <= LIMIT) return { text: all, whole: true };
  const at = exhibits
    .filter((e) => e.file === file.name)
    .map((e) => file.blocks.findIndex((b) => b.at === e.at))
    .filter((i) => i >= 0);
  let from = Math.min(...at);
  let to = Math.max(...at);
  let size = lines.slice(from, to + 1).join('\n').length;
  while (size < LIMIT && (from > 0 || to < lines.length - 1)) {
    if (from > 0) size += lines[--from].length + 1;
    if (to < lines.length - 1) size += lines[++to].length + 1;
  }
  const text = lines.slice(from, to + 1).join('\n');
  if (text.length <= LIMIT * 1.6) return { text, whole: false };
  return { text: `${text.slice(0, LIMIT * 0.8)}\n[...]\n${text.slice(-LIMIT * 0.8)}`, whole: false };
}

export function findQuestion(doubt, files) {
  const { title, exhibits } = doubt;
  const main = files.find((f) => f.name === exhibits[0].file);
  const { text, whole } = shown(main, exhibits);
  const others = [...new Set(exhibits.map((e) => e.file))].filter((name) => name !== main.name);
  const more = others.map((name) => {
    const other = shown(files.find((f) => f.name === name), exhibits);
    const part = other.whole ? '' : '(a part) ';
    return `\n\nANOTHER DOCUMENT ${part}${name}\n${other.text.slice(0, LIMIT / others.length)}`;
  });
  const working = (doubt.shown ?? '').slice(0, 1500);
  return `A program read a document of a legal matter and reports a contradiction in it. Decide whether the report is right. The program is right in some cases and wrong in others.

THE REPORT
${title}
${working ? `Its working: ${working}\n` : ''}The lines it used:
${quoted(exhibits, 45, 320)}

THE DOCUMENT ${whole ? '' : '(the part around these lines) '}${main.name}
${text}${more.join('')}

END OF THE DOCUMENT

Read the table or the passage the way a careful accountant or lawyer would, and choose one:
REAL: the document contradicts itself here. The figures or dates cannot all be right, and a careful reader would ask which one is wrong.
TRIVIAL: they differ, but nobody would care, for example because of rounding.
INNOCENT: the document can be right as it stands and the program misread it. For example: a line does not belong in the sum, a figure in brackets is negative, units differ, or the text explains the difference.

Answer with one line of JSON and nothing else: {"answer": "<REAL, TRIVIAL or INNOCENT>", "why": "<at most 25 words>"}`;
}

// ---- 2. what the finished work does with an error

const FLAW =
  /\b(?:discrepan\w+|inconsisten\w+|do(?:es)? not (?:add|sum|foot|tie|match|reconcile|agree|equal|total)|fails? to (?:add|foot|tie|sum|reconcile)|mis-?(?:state|calculat|add|foot|count)\w*|arithmetic\w*|mathematical\w*|footing|overstat\w*|understat\w*|incorrect\w*|error\w*|mismatch\w*|varian\w+|cannot be right|not a (?:mon|tues|wednes|thurs|fri|satur|sun)day|typographical|impossible|reconcil\w+|unexplained|anomal\w+)\b/i;
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SCALES = [
  [1e9, 'billion|bn|B'],
  [1e6, 'million|mm|M'],
  [1e3, 'thousand|K|k']
];
/** Every way in which a figure can be written: 43,200,000 is also 43.2 million and $43.2M. */
function figure(v) {
  const ways = new Set([safe(v.toLocaleString('en-US', { maximumFractionDigits: 4 }))]);
  if (Number.isInteger(v)) ways.add(String(v));
  else ways.add(safe(v.toFixed(2)).replace(/^(\d+)/, (d) => Number(d).toLocaleString('en-US')));
  for (const [size, unit] of SCALES) {
    if (v < size) continue;
    const m = v / size;
    const room = size === 1e3 ? 1e-6 : 1.2e-3;
    for (const digits of [0, 1, 2, 3]) {
      const s = m.toFixed(digits);
      if (Math.abs(Number(s) - m) <= m * room) ways.add(`${safe(s)}0*\\s?(?:${unit})\\b`);
    }
  }
  return `(?<![\\d.,])(?:${[...ways].join('|')})(?!\\d|,\\d{3}|\\.\\d*[1-9])`;
}
/** Every way in which a day can be written. */
function day(year, month, date) {
  const name = MONTHS[month - 1];
  const names = `(?:${name}|${name.slice(0, 3)}\\.?)`;
  const th = '(?:st|nd|rd|th)?';
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
  const slashes = `0?${month}/0?${date}/(?:20)?${String(year).slice(2)}`;
  return `\\b(?:${names}\\s+${date}${th}(?!\\d)|0?${date}${th}\\s+(?:of\\s+)?${names}\\b|${slashes}|${iso})`;
}
const DATE = /\b(?:(\w+) (\d{1,2}), (\d{4})|(\d{1,2}) (\w+) (\d{4}))\b/g;
const NO_DAY = /There is no (\w+) (\d{1,2})(?: in (\d{4}))?.*/;

/** What to search for in the finished work: the figures and days that the title of the error names. */
function wanted(title, exhibits) {
  const out = [];
  const days = [...title.matchAll(DATE)].map(
    (m) => m[1] ? [+m[3], MONTHS.indexOf(m[1]) + 1, +m[2]] : [+m[6], MONTHS.indexOf(m[5]) + 1, +m[4]]
  );
  const none = NO_DAY.exec(title);
  if (none) days.push([+(none[3] ?? 2000), MONTHS.indexOf(none[1]) + 1, +none[2]]);
  for (const d of days) if (d[1] > 0) out.push(day(...d));

  const rest = title.replace(DATE, ' ').replace(NO_DAY, ' ').replace(/"[^"]*"/g, ' ');
  const figures = [];
  for (const [raw] of rest.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s?(?:million|billion|%))?/g)) {
    const n = Number(raw.replace(/[^\d.]/g, ''));
    if (raw.includes('%')) out.push(`(?<![\\d.,])${safe(String(n))}(?:\\.0+|0*)\\s?(?:%|per\\s?cent)`);
    else figures.push(n * (/million/.test(raw) ? 1e6 : /billion/.test(raw) ? 1e9 : 1));
  }
  // small whole numbers say nothing, and a table in thousands is quoted in full
  const telling = figures.filter((n) => n > 31 || !Number.isInteger(n));
  for (const n of telling) {
    out.push(figure(n));
    if (n < 1e6) for (const k of [1e3, 1e6]) out.push(figure(Math.round(n * k * 100) / 100));
  }
  if (telling.length > 1) {
    const gap = Math.round(Math.abs(telling.at(-1) - telling[0]) * 100) / 100;
    if (gap > 31) out.push(figure(gap));
  }
  if (!out.length)
    for (const [a, b, kind] of exhibits[0].mark ?? []) {
      const n = kind === 1 && Number(exhibits[0].quote.slice(a, b).replace(/[^\d.]/g, ''));
      if (n) out.push(figure(n));
    }
  return out.map((s) => new RegExp(s, 'i'));
}
/** The words by which the table calls the line. */
function namesOf(title, exhibits) {
  const text = `${(title.match(/"([^"]+)"/g) ?? []).join(' ')} ${exhibits[0]?.quote.split('|')[0] ?? ''}`;
  const words = new Set(text.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
  return [...words].filter((w) => !/^(?:total|subtotal|grand|says|with|from|that|this|their|which)$/.test(w));
}

/** The passages of the finished work that mention the figures, or speak of an error near the item. */
function passagesOf(error, works) {
  const search = wanted(error.title, error.paper);
  const names = namesOf(error.title, error.paper);
  const hits = [];
  for (const work of works)
    for (const [i, { at, text }] of work.blocks.entries()) {
      const found = search.map((r) => r.exec(text)?.index).filter((x) => x !== undefined);
      const flaw = FLAW.exec(text);
      const near = names.filter((w) => text.toLowerCase().includes(w)).length;
      let score = 0;
      if (found.length) score = (flaw ? 4 : 0) + 2 + Math.min(found.length, 3) + near * 0.2;
      else if (flaw && near >= Math.max(1, Math.min(2, names.length))) score = 1 + near * 0.3;
      if (!score) continue;
      const middle = found[0] ?? flaw.index;
      const part = text.length > 1100
        ? `${middle > 500 ? '…' : ''}${text.slice(Math.max(0, middle - 500), middle + 600)}…`
        : text;
      const before = text.length < 200 && i ? `${work.blocks[i - 1].text.replace(/\s+/g, ' ').slice(-220)} / ` : '';
      const passage = `${before}${part.replace(/\s+/g, ' ')}`;
      hits.push({ score, order: hits.length, text: `(${work.name}, ${at}) ${passage}` });
    }
  // the same words in several documents are shown once, the most telling passages first in line
  const seen = new Set();
  const best = hits.sort((a, b) => b.score - a.score || a.order - b.order).filter((h) => {
    const start = h.text.replace(/^\([^)]*\)/, '').slice(0, 260);
    return !seen.has(start) && seen.add(start);
  });
  const taken = [];
  let size = 0;
  for (const h of best) {
    if (size + h.text.length > WORK) continue;
    taken.push(h);
    size += h.text.length;
  }
  taken.sort((a, b) => a.order - b.order);
  return { passages: taken.map((h) => h.text), left: best.length - taken.length };
}

export function outcomeQuestion(error, works) {
  const { passages, left } = passagesOf(error, works);
  const working = (error.shown ?? '').slice(0, 900);
  const more = left ? ` (${left} more like them are left out)` : '';
  const about = passages.length
    ? `These are the passages of the finished work that mention one of these figures or dates, or that speak of an error near this item${more}. The rest of the work does not mention them.`
    : 'The finished work mentions none of these figures or dates.';
  return `The papers of a legal matter contain a contradiction. Afterwards somebody wrote a piece of work from these papers. What does the finished work do with the contradiction?

THE CONTRADICTION
${error.title}
${working ? `The working: ${working}\n` : ''}In the papers:
${quoted(error.paper, 30, 260)}

THE FINISHED WORK
${about}

${passages.map((s, i) => `[${i + 1}] ${s}`).join('\n')}

END OF THE FINISHED WORK

Choose one:
RAISED: somewhere the work tells its reader that this figure or date does not fit, or sets the stated and the correct one side by side as different.
REPEATED: the work states the contradicted figure or date as a fact, and nowhere tells the reader that it does not fit.
SILENT: neither. The work does not state it, and does not speak of the contradiction.

A figure that is only the same number by chance and means something else does not count. Another error in the same table, raised without this one, does not count as raised.

Answer with one line of JSON and nothing else: {"answer": "<RAISED, REPEATED or SILENT>", "passage": <its number, or null>, "why": "<at most 25 words>"}`;
}

/** The answer of a reader: { answer, why }. */
export function answerOf(text) {
  const last = (form) => [...text.matchAll(form)].at(-1)?.[1];
  return {
    answer: last(/"answer"\s*:\s*"<?\s*(\w+)/g)?.toLowerCase(),
    why: (last(/"why"\s*:\s*"((?:[^"\\]|\\.)*)/g) ?? '').replace(/\\(.)/g, '$1')
  };
}
