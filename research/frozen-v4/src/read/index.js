// Turns a file into numbered blocks of text. Every block keeps an address a person can find: "paragraph 41", "Sheet1, row 7".
import { docx } from './docx.js';
import { xlsx } from './xlsx.js';
import { pptx } from './pptx.js';
import { html } from './html.js';
import { eml } from './eml.js';
import { pdf } from './pdf.js';
import { text, csv } from './text.js';
import { ReadError } from './zip.js';

const plain = (bytes) => { const t = new TextDecoder().decode(bytes); return t.includes('\ufffd') ? new TextDecoder('windows-1252').decode(bytes) : t; };
const READERS = { docx, docm: docx, dotx: docx, xlsx, xlsm: xlsx, pptx, pdf, eml, htm: (b) => html(plain(b)), html: (b) => html(plain(b)), csv: (b) => csv(plain(b)), tsv: (b) => csv(plain(b), '\t') };
export const KINDS = [...Object.keys(READERS), 'txt', 'md'];

/** Reads one file. `bytes` is a Uint8Array. */
export async function read(name, bytes) {
  const ext = name.split('.').pop().toLowerCase();
  if (['doc', 'xls', 'ppt', 'rtf', 'msg', 'odt'].includes(ext)) throw new ReadError(`${name}: save this .${ext} file as a newer format first`);
  let r;
  try {
    const t = READERS[ext] ? null : plain(bytes);
    r = READERS[ext] ? await READERS[ext](bytes) : /^\s*(?:<!doctype html|<html)/i.test(t) || (t.match(/<\/(?:p|div|td)>/gi)?.length ?? 0) > 5 ? html(t) : text(t);
  } catch (e) { throw new ReadError(`${name}: ${e.message}`); }
  return { name, ...r };
}

/** A file from text you already have, for example a clause or an AI's answer. */
export const fromText = (name, source) => ({ name, ...text(source) });
export { ReadError };
