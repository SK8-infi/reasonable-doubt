// Writes the made-up deal of the web page as real Office files: examples/deal and examples/memo.docx
import fs from 'node:fs/promises';
import path from 'node:path';
import { pack } from '../src/report/docx.js';
import { SAMPLES } from '../web/samples.js';

const x = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const types = (list) => `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([part, type]) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`;
const links = (list) => `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

function docx(text) {
  const paras = text
    .split(/\n\n/)
    .map((t, i) => {
      const title = i === 0;
      const head = /^(?:\d+\. \w[^.]*|[A-Z][A-Z ]+)$/.test(t);
      return `<w:p><w:pPr><w:spacing w:after="${head ? 80 : 160}"/></w:pPr><w:r><w:rPr>${title || head ? '<w:b/>' : ''}<w:sz w:val="${title ? 30 : 22}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`;
    })
    .join('');
  return pack(
    Object.entries({
      '[Content_Types].xml': types([['/word/document.xml', 'wordprocessingml.document.main']]),
      '_rels/.rels': links([['officeDocument', 'word/document.xml']]),
      'word/document.xml': `${HEAD}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`
    })
  );
}
const cells = (line) => [...line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map((m) => m[1] ?? m[2] ?? '');
function xlsx(csv, name) {
  // whole numbers get a thousands comma, shares one decimal and a percent sign, as in any real sheet
  const cell = (v, r, c) => {
    const at = `${'ABCDEFGH'[c]}${r + 1}`;
    const share = /^[\d.]+%$/.test(v);
    const n = share ? Number((parseFloat(v) / 100).toFixed(4)) : Number(v.replace(/,/g, ''));
    return v === ''
      ? ''
      : Number.isFinite(n) && /^\d/.test(v)
        ? `<c r="${at}" s="${share ? 2 : 1}"><v>${n}</v></c>`
        : `<c r="${at}" t="inlineStr"${r === 0 ? ' s="3"' : ''}><is><t>${x(v)}</t></is></c>`;
  };
  const rows = csv
    .trim()
    .split('\n')
    .map((l, r) => `<row r="${r + 1}">${cells(l).map((v, c) => cell(v, r, c)).join('')}</row>`)
    .join('');
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  return pack(
    Object.entries({
      '[Content_Types].xml': types([
        ['/xl/workbook.xml', 'spreadsheetml.sheet.main'],
        ['/xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet'],
        ['/xl/styles.xml', 'spreadsheetml.styles']
      ]),
      '_rels/.rels': links([['officeDocument', 'xl/workbook.xml']]),
      'xl/_rels/workbook.xml.rels': links([['worksheet', 'worksheets/sheet1.xml'], ['styles', 'styles.xml']]),
      'xl/workbook.xml': `${HEAD}<workbook xmlns="${main}" xmlns:r="${OFFICE}"><sheets><sheet name="${x(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/styles.xml': `${HEAD}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="170" formatCode="0.0%"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf numFmtId="3" applyNumberFormat="1"/><xf numFmtId="170" applyNumberFormat="1"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
      'xl/worksheets/sheet1.xml': `${HEAD}<worksheet xmlns="${main}"><cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="4" width="20" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`
    })
  );
}

const root = path.resolve(import.meta.dirname, '../examples');
const put = async (name, body) => {
  await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
  await fs.writeFile(path.join(root, name), body);
  console.log(`examples/${name}`);
};
for (const [name, text] of SAMPLES.memo.files) {
  const [, base, kind] = /^(.*)\.(\w+)$/.exec(name);
  await (
    kind === 'txt'
      ? put(`deal/${base}.docx`, docx(text))
      : kind === 'csv'
        ? put(`deal/${base}.xlsx`, xlsx(text, base))
        : put(`deal/${name}`, text)
  );
}
await put('memo.docx', docx(SAMPLES.memo.draft[1]));
