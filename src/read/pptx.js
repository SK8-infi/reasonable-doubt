import { unzip } from './zip.js';
import { scan, tidy } from './xml.js';

export async function pptx(bytes) {
  const z = unzip(bytes);
  const blocks = [];
  const order = (n) => +/(\d+)\.xml$/.exec(n)[1];
  let table = 0;
  for (const kindOf of ['slides/slide', 'notesSlides/notesSlide'])
    for (const part of z.names
      .filter((n) => new RegExp(`^ppt/${kindOf}\\d+\\.xml$`).test(n))
      .sort((a, b) => order(a) - order(b))) {
      const slide = `${kindOf[0] === 'n' ? 'notes to ' : ''}slide ${order(part)}`;
      let text = null;
      let keep = false;
      let line = 0;
      let row = null;
      let r = 0;
      let cell = null;
      for (const [kind, name] of scan(await z.text(part))) {
        const open = kind === 'open';
        if (kind === 'text') {
          if (keep && text !== null) text += name;
        } else if (name === 'a:t') keep = open;
        else if (name === 'a:br' && open && text !== null) text += ' ';
        else if (name === 'a:tbl' && open) {
          table++;
          r = 0;
        } else if (name === 'a:tr') {
          if (open) {
            row = [];
            r++;
          } else {
            if (row.some((c) => c.text))
              blocks.push({
                at: `${slide}, table row ${r}`,
                table: `p${table}`,
                row: r,
                cells: row,
                text: row.map((c) => c.text).join(' | ')
              });
            row = null;
          }
        } else if (name === 'a:tc' && row) {
          if (open) cell = { text: '' };
          else {
            row.push(cell);
            cell = null;
          }
        } else if (name === 'a:p') {
          if (open) text = '';
          else {
            const t = tidy(text ?? '');
            text = null;
            if (t && cell) cell.text += (cell.text ? ' ' : '') + t;
            else if (t) blocks.push({ at: `${slide}, line ${++line}`, text: t });
          }
        }
      }
    }
  return { blocks, facts: {} };
}
