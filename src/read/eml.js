import { html } from './html.js';
import { text } from './text.js';
import { tidy, western } from './xml.js';

const bytesOf = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
/** Text in the encoding that a mail names. */
function written(bytes, name = 'utf-8') {
  let decoder;
  try {
    decoder = new TextDecoder(name);
  } catch {
    decoder = new TextDecoder();
  }
  return decoder.encoding === 'windows-1252' ? western(bytes) : decoder.decode(bytes);
}
const quoted = (s) =>
  s.replace(/=\r?\n/g, '').replace(/=([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const word = (s) =>
  s.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=(?:\s+(?==\?))?/gi, (_, cs, how, body) =>
    written(bytesOf(how.toLowerCase() === 'b' ? atob(body) : quoted(body.replace(/_/g, ' '))), cs));

function part(raw) {
  const cut = /\r?\n\r?\n/.exec(raw);
  const head = {};
  const top = cut ? raw.slice(0, cut.index) : raw;
  for (const l of top.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const m = /^([\w-]+):\s*(.*)$/.exec(l);
    if (m) head[m[1].toLowerCase()] = m[2];
  }
  return { head, body: cut ? raw.slice(cut.index + cut[0].length) : '' };
}
function best(p) {
  const type = p.head['content-type'] ?? 'text/plain';
  const edge = /boundary="?([^";]+)"?/i.exec(type)?.[1];
  if (/^multipart\//i.test(type) && edge) {
    const kids = p.body
      .split(`--${edge}`)
      .slice(1)
      .filter((x) => !x.startsWith('--'))
      .map((x) => best(part(x.replace(/^\r?\n/, ''))))
      .filter(Boolean);
    return kids.find((k) => !k.html) ?? kids[0];
  }
  if (!/^text\//i.test(type) || /attachment/i.test(p.head['content-disposition'] ?? '')) return null;
  const how = (p.head['content-transfer-encoding'] ?? '').toLowerCase().trim();
  const raw = how === 'base64'
    ? atob(p.body.replace(/[^A-Za-z0-9+/=]/g, ''))
    : how === 'quoted-printable'
      ? quoted(p.body)
      : p.body;
  return { html: /html/i.test(type), body: written(bytesOf(raw), /charset="?([^";\s]+)/i.exec(type)?.[1]) };
}

export function eml(bytes) {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const mail = part(raw);
  const b = best(mail);
  const read = b ? (b.html ? html(b.body) : text(b.body)) : { blocks: [] };
  // Headers may hold raw UTF-8, which arrives here one byte per character.
  const heads = ['From', 'To', 'Cc', 'Date', 'Subject']
    .filter((h) => mail.head[h.toLowerCase()])
    .map((h) => ({ at: h, header: true, text: tidy(word(written(bytesOf(mail.head[h.toLowerCase()])))) }));
  return { blocks: [...heads, ...read.blocks.map((x) => ({ ...x, at: `body, ${x.at}` }))], facts: {} };
}
