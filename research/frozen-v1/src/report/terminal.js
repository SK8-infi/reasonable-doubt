import { GRADES, kindOf, covered, many, verdictOn } from './words.js';

const codes = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33, hit: '30;103', clash: '30;101' };
export function terminal(r, { color = false, width = 100, all = false } = {}) {
  const c = (name, s) => (color ? `\x1b[${codes[name]}m${s}\x1b[0m` : name === 'hit' || name === 'clash' ? `[${s}]` : s);
  const wrap = (s, pad = '   ') => { const out = []; let line = ''; for (const w of s.split(/\s+/)) { if (line && plain(line).length + plain(w).length + 1 > width - pad.length) { out.push(line); line = w; } else line += (line ? ' ' : '') + w; } return [...out, line].map((l) => pad + l).join('\n'); };
  const plain = (s) => s.replace(/\x1b\[[\d;]*m/g, '');
  const quote = (e) => { // the words around the marks, with the marks shown
    const marks = [...(e.mark ?? [])].sort((a, b) => a[0] - b[0]), a = Math.max(0, (marks[0]?.[0] ?? 0) - 90), z = Math.min(e.quote.length, (marks.at(-1)?.[1] ?? 0) + 110);
    let out = '', at = a;
    for (const [x, y] of marks) { if (x < at) continue; out += e.quote.slice(at, x) + e.quote.slice(x, y).split(' ').map((w) => c('hit', w)).join(' '); at = y; }
    return `${a > 0 ? '... ' : ''}${out}${e.quote.slice(at, z)}${z < e.quote.length ? ' ...' : ''}`;
  };
  const show = (d, i) => {
    const e = d.exhibits, few = e.length > 4 ? [e[0]] : e;
    return [`${c('bold', `${i + 1}. ${d.title}`)}`, `   ${c(d.grade === 'proved' ? 'red' : d.grade === 'if' ? 'yellow' : 'dim', GRADES[d.grade].label)} ${c('dim', `· ${kindOf(d)}`)}`, ...few.flatMap((x) => [c('dim', wrap(`${x.file}, ${x.at}`)), wrap(quote(x), '   │ ')]), ...(few.length < e.length ? [c('dim', `   and ${e.length - 1} lines of the same table`)] : []), ...(d.grade !== 'argued' && d.shown ? [wrap(`Checked: ${d.shown}`)] : []), ...(d.premise ? [wrap(`Assumes: ${d.premise}`)] : []), ...(d.hint ? [wrap(d.hint)] : []), ...(d.ask ? [wrap(`→ ${d.ask}`)] : []), ''].join('\n');
  };
  const cov = covered(r), top = all ? r.doubts : r.doubts.slice(0, 25);
  return [
    ...(r.draft ? [c('bold', `THE DRAFT  ${r.draft.name}`), '', wrap(verdictOn(r.draft)), '', ...r.draft.doubts.map(show), ...(r.draft.follow ?? []).map((f) => `   ${c(f.verdict === 'raised' ? 'green' : 'red', f.verdict.padEnd(9))} ${f.title}`), ...(r.draft.follow?.length ? [''] : [])] : []),
    c('bold', `${many(r.doubts.length, 'DOUBT').toUpperCase()} TO SETTLE`), '', ...top.map(show), ...(top.length < r.doubts.length ? [`   ${r.doubts.length - top.length} more. Use --all, or write a report with --out report.html`, ''] : []),
    ...(r.housekeeping.length ? [c('bold', 'STATE OF THE PAPERS'), '', ...r.housekeeping.slice(0, all ? undefined : 12).map((d) => wrap(`${d.exhibits[0]?.file ?? d.proof.file}: ${d.title}`, '   ')), ''] : []),
    c('dim', wrap(`Read ${cov.read}.${cov.fine.length ? ` Checked and in order: ${cov.fine.join(', ')}.` : ''}`, '')),
  ].join('\n');
}
