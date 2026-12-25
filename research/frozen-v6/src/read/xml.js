// A small forward-only scanner for XML and HTML. It yields [kind, name, attributes] for tags and ['text', text] for
// text.
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018',
  rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d', sect: '§', para: '¶', bull: '•', middot: '·', hellip: '…',
  copy: '©', reg: '®', trade: '™', pound: '£', euro: '€', yen: '¥', cent: '¢', deg: '°', times: '×', divide: '÷',
  plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾', shy: '\u00ad', ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '',
  zwj: '', dagger: '†', Dagger: '‡', eacute: 'é', egrave: 'è', uuml: 'ü', ouml: 'ö', auml: 'ä', ccedil: 'ç',
  ntilde: 'ñ', oacute: 'ó', aacute: 'á', iacute: 'í'
};
// The characters 128 to 159 of the old Western code page, Windows-1252. Old web pages number them by it, too.
const WESTERN = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
/** Text in the old Western code page. TextDecoder knows it as well, but that of Node 20 loses quotes and dashes. */
export const western = (bytes) => Array.from(bytes, (c) => WESTERN[c - 128] ?? String.fromCharCode(c)).join('');

export const decode = (s) =>
  !s.includes('&')
    ? s
    : s.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]\w*));?/gi, (all, hex, dec, name) => {
        if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? all;
        const n = hex ? parseInt(hex, 16) : +dec;
        return WESTERN[n - 128] ?? (n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '');
      });

const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[!?][^>]*>|<(\/?)([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+|<)/g;
export function* scan(source) {
  for (const m of source.matchAll(TOKEN)) {
    if (m[3]) {
      yield [m[2] ? 'close' : 'open', m[3], m[4]];
      if (m[5] && !m[2]) yield ['close', m[3], ''];
    } else if (m[1] !== undefined) yield ['text', m[1]];
    else if (m[6]) yield ['text', decode(m[6])];
  }
}

export function attr(raw, name) {
  const m = raw && new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(raw);
  return m ? decode(m[1] ?? m[2] ?? m[3]) : null;
}
// U+FB00 to U+FB06: PDFs often store "fi" in "fifteen" as one character
const JOINED = ['ff', 'fi', 'fl', 'ffi', 'ffl', 'st', 'st'];
export const tidy = (s) =>
  s.replace(/[ \t\r\n\f\v\u00a0\u2002-\u200a\u202f\u3000]+/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[\ufb00-\ufb06]/g, (c) => JOINED[c.charCodeAt(0) - 0xfb00])
    .trim();
