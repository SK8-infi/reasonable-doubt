// Words that are cut at the end of a line. A hyphen there can belong to the word, as in "long-term", or only cut it.

/**
 * All words of a document, without the pieces of words that are cut at the end of a line. The property `cuts` says that
 * the document often cuts words. `items` are lines and tables in the order in which they are read.
 */
export function vocabulary(items) {
  const words = new Set();
  const pairs = []; // what stands before a hyphen at the end of a line, and what comes after it
  let last = null;
  for (const l of items.flatMap((x) => x.bands?.flatMap((b) => b.lines) ?? [x])) {
    const cut = last?.cells.filter((c) => c.text.endsWith('-')) ?? [];
    for (const c of l.cells) {
      const before = cut.find((x) => Math.abs(x.x - c.x) < 3) ?? (l.cells.length === 1 && cut.at(-1));
      const a = before && /(\p{L}*\p{Ll})-$/u.exec(before.text);
      const b = /^\p{Ll}+/u.exec(c.text);
      if (a && b) pairs.push([a[1].toLowerCase(), b[0]]);
      const whole = c.text.replace(cut.length ? /^[\p{L}-]+|\p{L}+-$/gu : /\p{L}+-$/u, ' ').toLowerCase();
      for (const [w] of whole.matchAll(/\p{L}{3,}(?:-\p{L}+)*/gu)) words.add(w);
    }
    last = l;
  }
  // Half of a cut word is seldom a word itself.
  const cut = ([x, y]) => {
    if (words.has(x + y)) return 1;
    if (words.has(y) || words.has(`${x}-${y}`)) return -1;
    return words.has(x) ? -0.5 : 0.5;
  };
  words.cuts = pairs.reduce((n, p) => n + cut(p), 0) > 0;
  return words;
}

/** Joins the text of lines that follow each other. `words` is the vocabulary of the document. */
export function flow(texts, words) {
  return texts.reduce((all, t) => {
    const a = /(?:^|[^\p{L}\d-])((?:[\p{L}\d]+-)*?)([\p{L}\d]+)-$/u.exec(all);
    if (!a) return `${all} ${t}`;
    const b = /^\p{Ll}+(-?)/u.exec(t);
    if (!b || !/\p{Ll}$/u.test(a[2])) return /^[\p{L}\d]/u.test(t) ? all + t : `${all} ${t}`;
    const [x, y] = [a[2].toLowerCase(), b[0].replace('-', '')];
    const part = words.has(`${x}-${y}`) || !words.cuts || a[1] || b[1] || (words.has(y) && words.has(x));
    return (words.has(x + y) || !part ? all.slice(0, -1) : all) + t;
  });
}
