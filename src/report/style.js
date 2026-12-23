// The look of the reports. Colours follow the reader's light or dark setting, and nothing is loaded from outside.

/**
 * The doubts themselves. The web page and the page of evidence use these rules too, with the variables of style.css.
 */
export const CARDS = `
.count {
  max-width: 27ch;
  margin: 0 0 1.1rem;
  font: 400 clamp(1.9rem, 4.1vw, 3.3rem)/1.07 var(--serif);
  letter-spacing: -.03em;
  text-wrap: balance;
}
.count b {
  margin: 0 -.06em;
  padding: 0 .16em;
  background: var(--stroke-y) 0 55% / 100% 84% no-repeat;
  color: var(--onmark);
  font-weight: 400;
}
.sum p + p { max-width: 74ch; margin: 0; color: var(--soft); }
.legend { list-style: none; display: grid; gap: .5rem; margin: 1.5rem 0 0; padding: 0; color: var(--soft); }
.legend li { display: grid; grid-template-columns: 7.6rem 1fr; gap: .75rem; align-items: baseline; }
.grade {
  display: inline-block;
  justify-self: start;
  padding: .36rem .72rem .42rem;
  border: 1.5px solid var(--ink);
  border-radius: 99rem;
  color: var(--ink);
  font: 600 .88rem/1 var(--sans);
  white-space: nowrap;
}
.g-proved .grade { background: var(--ink); color: var(--card); }
.g-argued .grade { border-style: dashed; border-color: var(--soft); color: var(--soft); }
.kind { color: var(--soft); font-size: .95rem; }
/* A doubt begins with a line across the page, and its number stands in the margin. */
.doubt {
  position: relative;
  margin: 0;
  padding: 1.5rem 0 3.4rem 3.5rem;
  border-top: 2px solid var(--ink);
  scroll-margin-top: 6rem;
}
.doubt header { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .6rem 1.5rem; align-items: start; }
.doubt h3 { margin: 0; font: 650 1.4rem/1.22 var(--display); letter-spacing: -.018em; overflow-wrap: anywhere; }
.doubt .no {
  position: absolute;
  top: 1.42rem;
  left: 0;
  font: 400 2rem/1 var(--serif);
  letter-spacing: -.04em;
}
.tags { display: flex; flex-wrap: wrap; gap: .4rem .7rem; align-items: center; margin: .1rem 0 0; }
.exhibits {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
  gap: 1rem;
  margin: 1.35rem 0 1.25rem;
}
.exhibit { min-width: 0; margin: 0; padding: 1.1rem 1.3rem 1.35rem; background: var(--bg); border-radius: 10px; }
.exhibit:has(.grid) { grid-column: 1 / -1; }
.exhibit figcaption { margin-bottom: .55rem; color: var(--soft); font-size: .92rem; overflow-wrap: anywhere; }
.exhibit b { color: var(--ink); font-weight: 600; }
.exhibit blockquote, .small blockquote {
  margin: 0;
  font: 1.18rem/1.5 var(--serif);
  overflow-wrap: anywhere;
}
.exhibit mark {
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  margin: 0 -.08em;
  padding: .02em .14em .04em;
  background: var(--stroke-b) 0 60% / 100% 88% no-repeat;
  color: var(--onmark);
}
/* The two sides of a contradiction, or the doubtful figure and what it rests on */
.exhibit mark.t1, .exhibits:not(:has(.t1)) mark { background-image: var(--stroke-r); }
.grid { overflow-x: auto; background: var(--card); border-radius: 5px; }
.grid table {
  width: 100%;
  border-collapse: collapse;
  font: 1.06rem/1.4 var(--serif);
  font-variant-numeric: lining-nums tabular-nums;
}
.grid td, .grid th {
  max-width: 24rem;
  padding: .42rem .8rem;
  border-top: 1px solid var(--line);
  text-align: left;
  vertical-align: baseline;
}
.grid tr:first-child > * { border-top: 0; }
.grid th { width: 2.75rem; color: var(--soft); font: .88rem/1.4 var(--sans); }
.grid td.n { text-align: right; white-space: nowrap; }
.grid tr.result td { border-top: 1.5px solid var(--ink); font-weight: 700; }
/* What the kernel worked out, with its tick */
.working {
  position: relative;
  margin: 0 0 1rem;
  padding-left: 2.1rem;
  font: .96rem/1.55 var(--mono);
  overflow-wrap: anywhere;
}
.working::before {
  content: "";
  position: absolute;
  inset: .1rem auto auto 0;
  width: 1.4rem;
  height: 1.4rem;
  background: var(--raised);
  -webkit-mask: var(--tick) 50% / contain no-repeat;
  mask: var(--tick) 50% / contain no-repeat;
}
.doubt dl { display: grid; gap: .4rem; margin: 0; }
.line { display: grid; grid-template-columns: 5.4rem 1fr; gap: .75rem; }
.line dt { color: var(--soft); }
.line dd { max-width: 68ch; margin: 0; }
.line:last-child dd { font-weight: 600; }
.small { border-top: 1px solid var(--line); }
.small:last-child { border-bottom: 1px solid var(--line); }
.small summary { padding: .85rem 0; cursor: pointer; }
.small summary span { color: var(--soft); font-size: .92rem; }
.small[open] { padding-bottom: 1.4rem; }
.small .exhibits, .small .exhibit { margin-bottom: 1rem; }
.ask { padding-left: 1.4rem; }
.ask li { max-width: 72ch; margin-bottom: .6rem; }
.gone { margin: 0; padding-left: 1.1rem; }
.gone li { margin-bottom: .5rem; }
.gone span { color: var(--soft); font-size: .92rem; }
h2 + .kind { max-width: 68ch; margin: -.6rem 0 1.4rem; }
.rows summary { padding: .5rem .8rem; border-top: 1px solid var(--line); color: var(--soft); font-size: .95rem; cursor: pointer; }
.rows table { border-top: 1px solid var(--line); }
/* What the draft does with each doubt in its sources */
.grid:has(.follow) { margin-bottom: 3rem; background: none; border-radius: 0; }
.grid .follow { font: 1rem/1.5 var(--sans); }
.grid .follow td { max-width: none; padding: .9rem 1.5rem 1rem 0; vertical-align: top; }
.grid .follow tr:first-child td { padding-block: 0 .6rem; color: var(--soft); }
.grid .follow tr:nth-child(2) td { border-top: 2px solid var(--ink); }
.follow a { color: inherit; font-weight: 600; text-decoration: none; }
.follow a:hover { text-decoration: underline; }
.follow q { color: var(--soft); font: 1.08rem/1.45 var(--serif); }
.follow b::before {
  content: "";
  display: inline-block;
  width: .62rem;
  height: .62rem;
  margin-right: .5rem;
  border-radius: 50%;
  background: var(--soft);
}
.follow tr:first-child b::before { display: none; }
.f-repeated b::before { background: var(--repeated); }
.f-raised b::before { background: var(--raised); }
@media (max-width: 44rem) {
  .doubt { padding-left: 0; }
  .doubt header { grid-template-columns: 2.4rem minmax(0, 1fr); column-gap: 0; }
  .doubt .no { position: static; }
  .doubt .tags { grid-column: 2; }
  .exhibit { padding: .95rem 1rem 1.15rem; }
  .line { grid-template-columns: 1fr; gap: 0; }
  .legend li { grid-template-columns: 1fr; gap: .3rem; }
  .grid .follow td { padding-right: 1rem; }
}
/* Paper is white, whatever the screen was, and the marker strokes are half of the proof. */
@media print {
  .doubt, .follow tr { break-inside: avoid; }
  h2, h2 + p { break-inside: avoid; break-after: avoid; }
  .working::before { background: var(--tick) 0 / contain no-repeat; -webkit-mask: none; mask: none; }
  mark, .grade, .working::before, .follow *, .exhibit { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

/** A stroke of a marker pen: not quite straight, and a little uneven at both ends. */
const stroke = (color) => {
  const path = 'M.7 2.6C12 1 30 2.2 50 1.4S88 .5 99.2 1.7L99.9 9l-.8 9.6C82 19.6 60 18.2 40 19S9 18.6.4 19.2L0 10z';
  const box = `xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'`;
  return `url("data:image/svg+xml,%3Csvg ${box}%3E%3Cpath d='${path}' fill='%23${color}'/%3E%3C/svg%3E")`;
};
/** The page around them, for a report that is saved as a file: a sheet of a legal pad. */
export const PAGE = `
:root {
  color-scheme: light dark;
  --bg: #f1f4f0;
  --card: #fff;
  --ink: #14201b;
  --soft: #55635c;
  --line: #dbe2dd;
  --deep: #0c5840;
  --onmark: #14201b;
  --raised: #00875a;
  --repeated: #d1431f;
  --stroke-r: ${stroke('ff9f8c')};
  --stroke-b: ${stroke('a5d3ff')};
  --stroke-y: ${stroke('ffda47')};
  --tick: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='m4 13 5 5L20 6' fill='none' stroke='%23000' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  --sans: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
  --display: "Segoe UI Variable Display", "SF Pro Display", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
  --serif: "Times New Roman", Times, "Liberation Serif", Tinos, serif;
  --mono: ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace;
  --side: clamp(1rem, 4vw, 3rem);
  --margin: 4.6rem;
  --left: calc(max(var(--side), (100vw - 72rem) / 2) + var(--margin));
  --right: max(var(--side), (100vw - 72rem) / 2);
}
@media screen and (prefers-color-scheme: dark) {
  :root {
    --bg: #18221d;
    --card: #0f1613;
    --ink: #eaf0ec;
    --soft: #a3b3aa;
    --line: #2c3932;
    --deep: #7fdcb8;
    --raised: #1f9e76;
    --repeated: #e0674c;
  }
}
* { box-sizing: border-box; }
body {
  position: relative;
  min-height: 100vh;
  margin: 0;
  background: var(--card);
  color: var(--ink);
  font: 1.0625rem/1.55 var(--sans);
}
body::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 calc(var(--left) - 1.6rem);
  width: 7px;
  border-inline: 1.5px solid #e4573d;
  opacity: .5;
}
.cover {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem 2rem;
  justify-content: space-between;
  align-items: baseline;
  padding: 1.4rem var(--right) 1.3rem var(--left);
  background: #ffda47;
  color: #14201b;
}
.cover p { margin: 0; }
main { padding: 3rem var(--right) 5rem var(--left); }
main .doubt { margin-left: calc(-1 * var(--margin)); padding-left: var(--margin); }
h1, h2, h3 { text-wrap: balance; }
h1 { margin: 0; font: 700 1.25rem/1 var(--display); letter-spacing: -.02em; }
h1 mark { padding: .16em .28em .2em; border-radius: 2px; background: #14201b; color: #ffda47; }
h2 { margin: 4rem 0 1.4rem; font: 400 2.1rem/1.1 var(--serif); letter-spacing: -.025em; overflow-wrap: anywhere; }
footer { margin-top: 3.5rem; color: var(--soft); max-width: 68ch; }
a { color: var(--deep); }
:focus-visible { outline: 3px solid var(--deep); outline-offset: 2px; }
@media (max-width: 44rem) {
  :root { --margin: 0rem; }
  body::before { display: none; }
}
@media print {
  :root { color-scheme: light; font-size: 78%; }
  body { background: #fff; }
  .cover, .cover *, body::before { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
