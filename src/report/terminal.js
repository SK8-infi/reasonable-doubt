// The report as text in a terminal.
import { GRADES, NOTHING, kindOf, covered, many, verdictOn, split, letGo } from './words.js';

const CODES = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33, hit: '30;103' };
const GRADE = { proved: 'red', if: 'yellow', argued: 'dim' };
const VERDICT = { raised: 'green', unsure: 'yellow' };
const plain = (s) => s.replace(/\x1b\[[\d;]*m/g, '');

export function terminal(r, { color = false, width = 100, all = false } = {}) {
  const c = (name, s) => {
    if (color) return `\x1b[${CODES[name]}m${s}\x1b[0m`;
    return name === 'hit' ? `[${s}]` : s;
  };
  const section = (title, lines) => (lines.length ? [c('bold', title), '', ...lines, ''] : []);
  const wrap = (s, pad = '   ') => {
    const out = [];
    let line = '';
    for (const w of s.split(/\s+/)) {
      if (line && plain(line).length + plain(w).length + 1 > width - pad.length) {
        out.push(line);
        line = w;
      } else line += (line ? ' ' : '') + w;
    }
    return [...out, line].map((l) => pad + l).join('\n');
  };
  /** The words around the marks, with the marks shown. Colour is set word by word, so that a line can break. */
  const quote = (e) => {
    const marks = [...(e.mark ?? [])].sort((a, b) => a[0] - b[0]);
    const a = Math.max(0, (marks[0]?.[0] ?? 0) - 90);
    const z = Math.min(e.quote.length, (marks.at(-1)?.[1] ?? 0) + 110);
    let out = '';
    let at = a;
    for (const [x, y] of marks) {
      if (x < at) continue;
      const hit = e.quote.slice(x, y);
      out += e.quote.slice(at, x) + (color ? hit.split(' ').map((w) => c('hit', w)).join(' ') : c('hit', hit));
      at = y;
    }
    return `${a > 0 ? '... ' : ''}${out}${e.quote.slice(at, z)}${z < e.quote.length ? ' ...' : ''}`;
  };
  const show = (d, i) => {
    const few = d.exhibits.length > 4 ? d.exhibits.slice(0, 1) : d.exhibits;
    const rest = d.exhibits.length - few.length;
    const notes = [
      d.grade !== 'argued' && d.shown && `Checked: ${d.shown}`,
      d.premise && `Assumes: ${d.premise}`,
      d.note,
      d.hint,
      d.ask && `→ ${d.ask}`
    ];
    return [
      c('bold', `${i + 1}. ${d.title}`),
      `   ${c(GRADE[d.grade], GRADES[d.grade].label)} ${c('dim', `· ${kindOf(d)}`)}`,
      ...few.flatMap((x) => [c('dim', wrap(`${x.file}, ${x.at}`)), wrap(quote(x), '   │ ')]),
      ...(rest ? [c('dim', `   and ${many(rest, 'line')} of the same table`)] : []),
      ...notes.filter(Boolean).map((x) => wrap(x)),
      ''
    ].join('\n');
  };
  const draftOf = (d) => [
    c('bold', `THE DRAFT  ${d.name}`),
    '',
    wrap(verdictOn(d)),
    '',
    ...d.doubts.map(show),
    ...(d.follow ?? []).map((f) => `   ${c(VERDICT[f.verdict] ?? 'red', f.verdict.padEnd(9))} ${f.title}`),
    ...(d.follow?.length ? [''] : [])
  ];

  const { read, fine, gap } = covered(r);
  const top = all ? r.doubts : r.doubts.slice(0, 25);
  const more = r.doubts.length - top.length;
  const { firm, loose } = split(top);
  const gone = letGo(r).map((x) => c('dim', wrap(`${x.file}, ${x.at}: ${x.line}`)));
  const papers = r.housekeeping.map((d) => wrap(`${d.exhibits[0]?.file ?? d.proof.file}: ${d.title}`));
  return [
    ...(r.draft ? draftOf(r.draft) : []),
    c('bold', `${many(r.doubts.length, 'DOUBT').toUpperCase()} TO SETTLE`),
    '',
    ...(r.doubts.length ? firm.map(show) : [`   ${NOTHING}`, '']),
    ...(loose.length ? [c('bold', 'WORTH A LOOK'), '', ...loose.map((d, i) => show(d, firm.length + i))] : []),
    ...(more ? [`   ${more} more. Use --all, or write a report with --out report.html`, ''] : []),
    ...section('STATE OF THE PAPERS', all ? papers : papers.slice(0, 12)),
    ...section(
      'SEEN AND LET GO',
      all || gone.length < 4 ? gone : [...gone.slice(0, 3), c('dim', `   and ${gone.length - 3} more`)]
    ),
    c('dim', wrap(`Read ${read}.${fine.length ? ` Checked and in order: ${fine.join(', ')}.` : ''}`, '')),
    ...(gap ? [c('yellow', wrap(gap, ''))] : [])
  ].join('\n');
}
