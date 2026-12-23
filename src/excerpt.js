// Cuts a readable, letter-for-letter excerpt around a finding.
export function excerpt(file, block, start = 0, end = block.text.length, pad = 120) {
  const t = block.text;
  let a = Math.max(0, start - pad);
  let b = Math.min(t.length, end + pad);
  if (a > 0) {
    const stop = Math.max(t.lastIndexOf('. ', start) + 2, t.lastIndexOf('; ', start) + 2);
    a = stop > a && stop <= start ? stop : t.indexOf(' ', a) + 1 || a;
  }
  if (a > start) a = start;
  if (b < t.length) {
    const stop = t.slice(end, b).search(/[.;](?:\s|$)/);
    b = stop >= 0 ? end + stop + 1 : Math.max(end, t.lastIndexOf(' ', b));
  }
  return { file: file.name, at: block.at, quote: t.slice(a, b), mark: [[start - a, end - a]] };
}
