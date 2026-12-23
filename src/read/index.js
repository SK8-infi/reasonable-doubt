// Turns a file into numbered blocks of text. Every block keeps an address a person can find: "paragraph 41", "Sheet1,
// row 7".
import { docx } from './docx.js';
import { xlsx } from './xlsx.js';
import { pptx } from './pptx.js';
import { html } from './html.js';
import { eml } from './eml.js';
import { pdf } from './pdf.js';
import { text, csv } from './text.js';
import { western } from './xml.js';
import { ReadError } from './zip.js';

/** The text of a file in UTF-8, in UTF-16 (Notepad's and Excel's "Unicode") or in the old Western code page. */
function plain(bytes) {
  const start = (bytes[0] << 8) | bytes[1];
  if (start === 0xfffe) return new TextDecoder('utf-16le').decode(bytes);
  if (start === 0xfeff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.subarray(0, 4096).includes(0)) throw new ReadError('this is not a text file');
  const t = new TextDecoder().decode(bytes);
  return t.includes('\ufffd') ? western(bytes) : t;
}
const READERS = {
  docx,
  docm: docx,
  dotx: docx,
  xlsx,
  xlsm: xlsx,
  pptx,
  pdf,
  eml,
  htm: (b) => html(plain(b)),
  html: (b) => html(plain(b)),
  csv: (b) => csv(plain(b)),
  tsv: (b) => csv(plain(b), '\t')
};
export const KINDS = [...Object.keys(READERS), 'txt', 'md'];
const OLD = ['doc', 'xls', 'ppt', 'rtf', 'msg', 'odt'];
const PICTURES = ['png', 'jpg', 'jpeg', 'gif', 'tif', 'tiff', 'bmp', 'webp', 'heic'];

/** Reads one file. `bytes` is a Uint8Array. */
export async function read(name, bytes) {
  const ext = name.split('.').pop().toLowerCase();
  if (OLD.includes(ext)) throw new ReadError(`${name}: save this .${ext} file as a newer format first`);
  if (PICTURES.includes(ext)) throw new ReadError(`${name}: this is a picture. Run text recognition (OCR) on it first`);
  let r;
  try {
    const t = READERS[ext] ? null : plain(bytes);
    r = READERS[ext]
      ? await READERS[ext](bytes)
      : /^\s*(?:<!doctype html|<html)/i.test(t) || (t.match(/<\/(?:p|div|td)>/gi)?.length ?? 0) > 5
        ? html(t)
        : text(t);
    if (!r.blocks.length)
      throw new ReadError(
        'there is no text in this file. If it holds pictures of pages, run text recognition (OCR) on it first'
      );
  } catch (e) {
    if (e instanceof ReadError) throw new ReadError(`${name}: ${e.message}`);
    throw new ReadError(`${name}: this file seems to be damaged. Open it and save it again (${e.message})`);
  }
  return { name, ...r };
}

/**
 * A file from text you already have, for example a clause or an AI's answer. If the name says .csv, .tsv or .html, it
 * is read as one.
 */
export function fromText(name, source) {
  const kind = /\.(csv|tsv|html?)$/i.exec(name)?.[1].toLowerCase();
  return {
    name,
    ...(!kind ? text(source) : kind === 'csv' ? csv(source) : kind === 'tsv' ? csv(source, '\t') : html(source))
  };
}
export { ReadError };
