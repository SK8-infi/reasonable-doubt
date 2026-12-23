// Reads the text of a PDF: objects, streams, fonts, then lines, paragraphs and table rows from the positions on the
// page. A PDF has no notion of a paragraph or a table. What comes out here is rebuilt from where each piece of text was
// drawn.
import { inflate, ReadError } from './zip.js';
import { tidy, western } from './xml.js';

const latin = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return s;
};
const toBytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

class Name {
  constructor(name) {
    this.name = name;
  }
}
class Ref {
  constructor(id) {
    this.id = id;
  }
}
class Op {
  constructor(op) {
    this.op = op;
  }
}
const END = new Op('');

/** Reads PDF syntax from a string of bytes. Content streams use the same syntax with operators in between. */
class Lexer {
  constructor(s, at = 0) {
    this.s = s;
    this.at = at;
  }
  skip() {
    for (const s = this.s;;) {
      const c = s.charCodeAt(this.at);
      if (c === 37) {
        while (this.at < s.length && !/[\r\n]/.test(s[this.at])) this.at++;
      } else if (c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0) this.at++;
      else return;
    }
  }
  next(deep = 0) {
    this.skip();
    const { s } = this;
    const c = s[this.at];
    if (c === undefined || deep > 60) return END;
    if (c === '(') return this.string();
    if (c === '/') {
      const m = /[^\s()<>[\]{}/%\0]*/y;
      m.lastIndex = this.at + 1;
      const n = m.exec(s)[0];
      this.at += n.length + 1;
      return new Name(n.replace(/#([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
    }
    if (c === '<' && s[this.at + 1] === '<') {
      const d = {};
      for (this.at += 2;;) {
        const k = this.next(deep + 1);
        if (!(k instanceof Name)) {
          if (k === END || k.op === '>>') return d;
          continue;
        }
        const v = this.next(deep + 1);
        if (v instanceof Op) {
          if (v.op === '>>' || v === END) return d;
          continue;
        }
        d[k.name] = v;
      }
    }
    if (c === '<') {
      const z = s.indexOf('>', this.at);
      const h = s.slice(this.at + 1, z < 0 ? s.length : z).replace(/[^\da-f]/gi, '');
      this.at = z < 0 ? s.length : z + 1;
      return (h.length % 2 ? `${h}0` : h).replace(/../g, (x) => String.fromCharCode(parseInt(x, 16)));
    }
    if (c === '[') {
      const a = [];
      for (this.at++;;) {
        const v = this.next(deep + 1);
        if (v instanceof Op) {
          if (v.op === ']' || v === END) return a;
          continue;
        }
        a.push(v);
      }
    }
    if (c === '>' && s[this.at + 1] === '>') {
      this.at += 2;
      return new Op('>>');
    }
    if (c === ']' || c === '{' || c === '}' || c === ')' || c === '>') {
      this.at++;
      return new Op(c);
    }
    const m = /[^\s()<>[\]{}/%\0]+/y;
    m.lastIndex = this.at;
    const w = m.exec(s)[0];
    this.at += w.length;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)/.test(w)) {
      const r = /^\d+$/.test(w) && /\s+\d+\s+R(?![A-Za-z])/y;
      if (r) {
        r.lastIndex = this.at;
        const x = r.exec(s);
        if (x) {
          this.at += x[0].length;
          return new Ref(+w);
        }
      }
      return parseFloat(w);
    }
    return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : new Op(w);
  }
  string() {
    let out = '';
    let deep = 1;
    const { s } = this;
    for (this.at++; this.at < s.length; this.at++) {
      const c = s[this.at];
      if (c === '\\') {
        const n = s[++this.at];
        const o = /[0-7]{1,3}/y;
        o.lastIndex = this.at;
        const x = o.exec(s);
        if (x) {
          out += String.fromCharCode(parseInt(x[0], 8) & 255);
          this.at += x[0].length - 1;
        } else if (n === '\r') {
          if (s[this.at + 1] === '\n') this.at++;
        } else if (n !== '\n') out += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[n] ?? n;
      } else if (c === '(') {
        deep++;
        out += c;
      } else if (c === ')') {
        if (!--deep) {
          this.at++;
          return out;
        }
        out += c;
      } else out += c;
    }
    return out;
  }
}

const FILTERS = {
  FlateDecode: flate,
  Fl: flate,
  LZWDecode: lzw,
  LZW: lzw,
  ASCIIHexDecode: hex,
  AHx: hex,
  ASCII85Decode: a85,
  A85: a85
};
/** Two bytes in front say what follows. The checksum behind is not looked at: many programs write a wrong one. */
async function flate(b, spoilt) {
  const { data, broken } = await inflate(b.subarray(2));
  if (broken) spoilt();
  return data;
}
function hex(b) {
  return toBytes(new Lexer(`<${latin(b).split('>')[0]}>`).next());
}
function a85(b) {
  const s = latin(b).replace(/\s/g, '').split('~')[0].replace(/z/g, '!!!!!');
  const out = [];
  for (let i = 0; i < s.length; i += 5) {
    const g = s.slice(i, i + 5);
    const n = [...g.padEnd(5, 'u')].reduce((v, c) => v * 85 + c.charCodeAt(0) - 33, 0);
    for (let k = 0; k < g.length - 1; k++) out.push(Math.floor(n / 256 ** (3 - k)) & 255);
  }
  return Uint8Array.from(out);
}
function lzw(b) {
  const out = [];
  let table = [];
  let bits = 9;
  let buf = 0;
  let have = 0;
  let last = null;
  const reset = () => {
    table = Array.from({ length: 258 }, (_, i) => (i < 256 ? [i] : []));
    bits = 9;
    last = null;
  };
  reset();
  for (const x of b) {
    buf = ((buf << 8) | x) & 0xffffff;
    have += 8;
    if (have < bits) continue;
    const code = (buf >> (have - bits)) & ((1 << bits) - 1);
    have -= bits;
    if (code === 257) break;
    if (code === 256) {
      reset();
      continue;
    }
    const e = table[code] ?? (last && [...last, last[0]]);
    if (!e) break;
    for (const v of e) out.push(v);
    if (last) table.push([...last, e[0]]);
    last = e;
    bits = table.length >= 2047 ? 12 : table.length >= 1023 ? 11 : table.length >= 511 ? 10 : 9;
  }
  return Uint8Array.from(out);
}
function unpredict(data, p) { // undoes the row filters used in cross-reference and object streams
  if (!(p?.Predictor >= 10)) return data;
  const unit = Math.max(1, ((p.Colors ?? 1) * (p.BitsPerComponent ?? 8)) >> 3);
  const w = Math.ceil(((p.Columns ?? 1) * (p.Colors ?? 1) * (p.BitsPerComponent ?? 8)) / 8);
  const rows = Math.floor(data.length / (w + 1));
  const out = new Uint8Array(rows * w);
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < w; i++) {
      const at = r * w + i;
      const a = i >= unit ? out[at - unit] : 0;
      const b = r ? out[at - w] : 0;
      const c = r && i >= unit ? out[at - w - unit] : 0;
      const t = data[r * (w + 1)];
      const q = a + b - c;
      const [x, y, z] = [Math.abs(q - a), Math.abs(q - b), Math.abs(q - c)];
      out[at] = data[r * (w + 1) + 1 + i] + [0, a, b, (a + b) >> 1, x <= y && x <= z ? a : y <= z ? b : c][t];
    }
  return out;
}

const DAMAGED = 'this PDF is damaged. Open it, print it to a new PDF and use that one';

class Pdf {
  static async open(bytes) {
    const p = new Pdf();
    const s = (p.s = latin(bytes));
    p.bytes = bytes;
    p.objects = new Map();
    p.streams = new Map();
    p.broken = new Set(); // streams that could not be read to the end
    p.trailer = {};
    // the latest version of an object wins
    for (const m of s.matchAll(/(?<!\d)(\d+)\s+\d+\s+obj\b/g)) p.objects.set(+m[1], { at: m.index + m[0].length });
    for (const m of s.matchAll(/\btrailer\b/g)) {
      const t = new Lexer(s, m.index + 7).next();
      if (t && !(t instanceof Op)) Object.assign(p.trailer, t);
    }
    const packed = [];
    for (const id of [...p.objects.keys()]) {
      const o = p.objects.get(id);
      const head = s.slice(o.at, o.at + 400).split(/endobj|\bstream\b/)[0];
      if (/\/ObjStm\b/.test(head)) packed.push(id);
      else if (/\/XRef\b/.test(head)) Object.assign(p.trailer, p.get(new Ref(id)));
    }
    if (p.trailer.Encrypt)
      throw new ReadError('this PDF is protected. Save an unprotected copy first, for example by printing it to PDF');
    for (const id of packed) {
      const d = p.get(new Ref(id));
      const text = latin(await p.stream(new Ref(id)));
      if (p.broken.has(id)) throw new ReadError(DAMAGED);
      const n = new Lexer(text);
      const list = [];
      for (let i = 0; i < d.N; i++) list.push([n.next(), n.next()]);
      for (const [num, off] of list)
        if (typeof num === 'number' && !(p.objects.get(num)?.at > p.objects.get(id).at))
          p.objects.set(num, { value: new Lexer(text, p.get(d.First) + off).next() });
    }
    return p;
  }
  get(x) {
    for (let n = 0; x instanceof Ref && n < 20; n++) {
      const o = this.objects.get(x.id);
      if (!o) return null;
      if (!('value' in o)) {
        const l = new Lexer(this.s, o.at);
        o.value = l.next();
        if (o.value && typeof o.value === 'object' && !(o.value instanceof Op)) {
          const m = /\s*stream(?:\r\n|\n|\r)/y;
          m.lastIndex = l.at;
          if (m.exec(this.s)) o.data = m.lastIndex;
        }
      }
      x = o.value;
    }
    return x instanceof Ref || x instanceof Op ? null : x;
  }
  async stream(ref) {
    if (!(ref instanceof Ref)) return new Uint8Array();
    if (this.streams.has(ref.id)) return this.streams.get(ref.id);
    const d = this.get(ref);
    const o = this.objects.get(ref.id);
    const spoilt = () => this.broken.add(ref.id);
    if (!d || o?.data === undefined) {
      spoilt();
      return new Uint8Array();
    }
    let size = this.get(d.Length);
    if (!(size >= 0) || !/^\s*endstream/.test(this.s.slice(o.data + size, o.data + size + 20))) {
      const z = this.s.indexOf('endstream', o.data);
      if (z < 0) spoilt();
      size = (z < 0 ? this.s.length : z) - o.data;
    }
    let data = this.bytes.subarray(o.data, o.data + size);
    const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
    const parms = list(this.get(d.DecodeParms ?? d.DP));
    for (const [i, f] of list(this.get(d.Filter ?? d.F)).entries()) {
      const run = FILTERS[this.get(f)?.name];
      if (!run) {
        spoilt();
        data = new Uint8Array();
        break;
      }
      data = unpredict(await run(data, spoilt), this.get(parms[i]));
    }
    this.streams.set(ref.id, data);
    return data;
  }
  /** The drawing instructions in a stream. `out` learns of it if they break off. */
  async drawing(ref, out) {
    const s = latin(await this.stream(ref));
    if (this.broken.has(ref?.id)) out.broken = true;
    return s;
  }
  root() {
    return (
      this.get(this.trailer.Root) ??
      [...this.objects.keys()].map((id) => this.get(new Ref(id))).find((o) => o?.Type?.name === 'Catalog')
    );
  }
  pages() {
    const out = [];
    const seen = new Set();
    const top = this.root()?.Pages;
    const visit = (ref, from) => {
      const p = this.get(ref);
      if (!p || seen.has(p) || out.length > 5000) return;
      seen.add(p);
      const own = {
        Resources: p.Resources ?? from.Resources,
        Rotate: p.Rotate ?? from.Rotate,
        MediaBox: p.MediaBox ?? from.MediaBox
      };
      if (p.Kids) for (const k of this.get(p.Kids) ?? []) visit(k, own);
      else out.push({ ...p, ...own });
    };
    visit(top, {});
    out.missing = Math.max(0, (this.get(this.get(top)?.Count) || 0) - out.length);
    return out;
  }
}

const GLYPHS = {
  space: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: '\'',
  quoteright: '’', quoteleft: '‘', parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-',
  minus: '−', period: '.', slash: '/', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?',
  at: '@', bracketleft: '[', backslash: '\\', bracketright: ']', asciicircum: '^', underscore: '_', grave: '`',
  braceleft: '{', bar: '|', braceright: '}', asciitilde: '~', bullet: '•', endash: '–', emdash: '—', quotedblleft: '“',
  quotedblright: '”', quotesinglbase: '‚', quotedblbase: '„', ellipsis: '…', section: '§', paragraph: '¶',
  copyright: '©', registered: '®', trademark: '™', degree: '°', cent: '¢', sterling: '£', yen: '¥', Euro: '€', fi: 'fi',
  fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', onehalf: '½', onequarter: '¼', threequarters: '¾', multiply: '×',
  divide: '÷', plusminus: '±', dagger: '†', daggerdbl: '‡', periodcentered: '·', nbspace: ' ', sfthyphen: '-',
  germandbls: 'ß', ae: 'æ', AE: 'Æ', oslash: 'ø', Oslash: 'Ø', dotlessi: 'ı'
};
const ACCENTS = {
  grave: '\u0300',
  acute: '\u0301',
  circumflex: '\u0302',
  tilde: '\u0303',
  dieresis: '\u0308',
  ring: '\u030a',
  cedilla: '\u0327',
  caron: '\u030c'
};
function glyph(name) {
  if (GLYPHS[name] !== undefined) return GLYPHS[name];
  if (/^[A-Za-z]$/.test(name)) return name;
  let m = /^(?:uni|u)([\da-fA-F]{4,6})/.exec(name);
  if (m) return String.fromCodePoint(Math.min(0x10ffff, parseInt(m[1], 16)));
  m = /^([A-Za-z])(grave|acute|circumflex|tilde|dieresis|ring|cedilla|caron)$/.exec(name);
  if (m) return (m[1] + ACCENTS[m[2]]).normalize('NFC');
  m = /^([A-Za-z]+)[._]/.exec(name);
  return m ? glyph(m[1]) : '';
}
const STANDARD = {
  0x27: '’',
  0x60: '‘',
  0xaa: '“',
  0xba: '”',
  0xb1: '–',
  0xd0: '—',
  0xae: 'fi',
  0xaf: 'fl',
  0xb7: '•',
  0xad: '‹',
  0xa9: "'",
  0xb2: '†',
  0xb3: '‡',
  0xbc: '…',
  0xa7: '§',
  0xb6: '¶'
};

/** A font: how to cut a string into characters, what each one means, and how wide it is. */
async function font(pdf, ref) {
  const f = pdf.get(ref) ?? {};
  const kid = pdf.get(pdf.get(f.DescendantFonts)?.[0]);
  const wide = f.Subtype?.name === 'Type0';
  const map = new Map();
  const widths = new Map();
  let standard = 1000;
  let bytes = wide ? 2 : 1;
  if (f.ToUnicode instanceof Ref) {
    const t = latin(await pdf.stream(f.ToUnicode));
    const un = (h) => {
      let s = '';
      for (let i = 0; i + 3 < h.length + 1 && i < h.length; i += 4)
        s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
      return s;
    };
    const space = /begincodespacerange\s*<([\da-fA-F]+)>/.exec(t);
    if (space && wide) bytes = Math.max(1, space[1].length / 2);
    for (const m of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
      for (const x of m[1].matchAll(/<([\da-fA-F\s]+)>\s*<([\da-fA-F\s]*)>/g))
        map.set(parseInt(x[1], 16), un(x[2].replace(/\s/g, '')));
    for (const m of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
      for (const x of m[1].matchAll(/<([\da-fA-F]+)>\s*<([\da-fA-F]+)>\s*(?:<([\da-fA-F]+)>|\[([^\]]*)\])/g)) {
        const a = parseInt(x[1], 16);
        const z = Math.min(parseInt(x[2], 16), a + 65535);
        if (x[4] !== undefined) [...x[4].matchAll(/<([\da-fA-F]+)>/g)].forEach((y, i) => map.set(a + i, un(y[1])));
        else {
          const base = un(x[3]);
          for (let c = a; c <= z; c++)
            map.set(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - a));
        }
      }
  }
  if (!wide) {
    const enc = pdf.get(f.Encoding);
    const base = enc?.name ?? pdf.get(enc?.BaseEncoding)?.name;
    const mac = base === 'MacRomanEncoding' && new TextDecoder('macintosh');
    const letter = (c) => (mac ? mac.decode(Uint8Array.of(c)) : western([c]));
    for (let c = 32; c < 256; c++)
      if (!map.has(c)) map.set(c, !base && STANDARD[c] ? STANDARD[c] : letter(c));
    let c = 0;
    for (const x of pdf.get(enc?.Differences) ?? [])
      if (typeof x === 'number') c = x;
      else {
        const g = glyph(x?.name ?? '');
        if (g && !(f.ToUnicode && map.get(c) && map.get(c) !== '\ufffd' && c > 31 && !base)) map.set(c, g);
        c++;
      }
    // In a font of symbols the code of a "4" may draw a tick. It must not turn into a figure.
    if (!f.ToUnicode && /dingbats|wingdings/i.test(f.BaseFont?.name)) for (c = 33; c < 256; c++) map.set(c, '•');
    const w = pdf.get(f.Widths) ?? [];
    const first = pdf.get(f.FirstChar) ?? 0;
    w.forEach((v, i) => {
      const n = pdf.get(v);
      if (n > 0) widths.set(first + i, n);
    });
    standard = pdf.get(pdf.get(f.FontDescriptor)?.MissingWidth) || (w.length ? 500 : 520);
  } else if (kid) {
    standard = pdf.get(kid.DW) ?? 1000;
    const w = pdf.get(kid.W) ?? [];
    for (let i = 0; i < w.length;) {
      const a = pdf.get(w[i]);
      const b = pdf.get(w[i + 1]);
      if (Array.isArray(b)) {
        b.forEach((v, k) => widths.set(a + k, pdf.get(v)));
        i += 2;
      } else {
        for (let c = a; c <= Math.min(b, a + 65535); c++) widths.set(c, pdf.get(w[i + 2]));
        i += 3;
      }
    }
  }
  const scale = f.Subtype?.name === 'Type3' ? (pdf.get(f.FontMatrix)?.[0] ?? 0.001) : 0.001;
  return {
    // Identity fonts without a character map draw shapes nobody can name.
    unreadable: wide && !map.size,
    read(s) {
      const out = [];
      for (let i = 0; i + bytes <= s.length; i += bytes) {
        let c = 0;
        for (let k = 0; k < bytes; k++) c = c * 256 + s.charCodeAt(i + k);
        out.push({ t: map.get(c) ?? '', w: (widths.get(c) ?? standard) * scale, space: bytes === 1 && c === 32 });
      }
      return out;
    }
  };
}

const times = (a, b) => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5]
];

/** Follows the drawing instructions of a page and notes every piece of text with its place and size. */
async function draw(pdf, source, resources, ctm, out, fonts, deep = 0) {
  const lex = new Lexer(source);
  const stack = [];
  const res = pdf.get(resources) ?? {};
  const fontRefs = pdf.get(res.Font) ?? {};
  const forms = pdf.get(res.XObject) ?? {};
  let g = { ctm, f: null, size: 1, tc: 0, tw: 0, th: 1, tl: 0, rise: 0 };
  let saved = [];
  let tm = [1, 0, 0, 1, 0, 0];
  let tl = tm;
  const text = (s) => {
    if (typeof s !== 'string' || !g.f) return;
    let str = '';
    let width = 0;
    for (const c of g.f.read(s)) {
      str += c.t;
      width += (c.w * g.size + g.tc + (c.space ? g.tw : 0)) * g.th;
    }
    if (g.f.unreadable) out.lost += str.length || s.length / 2;
    const m = times(tm, g.ctm);
    const size = Math.hypot(m[2], m[3]) * g.size;
    if (str.trim() || str === ' ')
      out.push({
        t: str,
        x: m[4],
        y: m[5] + g.rise * Math.hypot(m[2], m[3]),
        w: width * Math.hypot(m[0], m[1]),
        size,
        turned: Math.abs(m[1]) > Math.abs(m[0])
      });
    tm = times([1, 0, 0, 1, width, 0], tm);
  };
  const line = (x, y) => {
    tl = times([1, 0, 0, 1, x, y], tl);
    tm = tl;
  };
  for (let steps = 0; steps < 4e6; steps++) {
    const v = lex.next();
    if (v === END) break;
    if (!(v instanceof Op)) {
      stack.push(v);
      if (stack.length > 200) stack.shift();
      continue;
    }
    const a = stack.splice(0);
    const n = (i) => (typeof a[i] === 'number' ? a[i] : 0);
    switch (v.op) {
      case 'q': saved.push({ ...g }); break;
      case 'Q': g = saved.pop() ?? g; break;
      case 'cm': g.ctm = times(a.slice(-6).map(Number), g.ctm); break;
      case 'BT': tm = tl = [1, 0, 0, 1, 0, 0]; break;
      case 'Tf': {
        const r = fontRefs[a[0]?.name];
        const key = r instanceof Ref ? r.id : r;
        if (r) {
          if (!fonts.has(key)) fonts.set(key, await font(pdf, r));
          g.f = fonts.get(key);
        }
        g.size = n(1);
        break;
      }
      case 'Td': line(n(0), n(1)); break;
      case 'TD':
        g.tl = -n(1);
        line(n(0), n(1));
        break;
      case 'Tm': if (a.length >= 6) tm = tl = a.slice(-6).map(Number); break;
      case 'T*': line(0, -g.tl); break;
      case 'TL': g.tl = n(0); break;
      case 'Tc': g.tc = n(0); break;
      case 'Tw': g.tw = n(0); break;
      case 'Tz': g.th = n(0) / 100; break;
      case 'Ts': g.rise = n(0); break;
      case 'Tj': text(a[0]); break;
      case "'":
        line(0, -g.tl);
        text(a[0]);
        break;
      case '"':
        g.tw = n(0);
        g.tc = n(1);
        line(0, -g.tl);
        text(a[2]);
        break;
      case 'TJ':
        for (const x of a[0] ?? [])
          if (typeof x === 'string') text(x);
          else if (typeof x === 'number') tm = times([1, 0, 0, 1, (-x / 1000) * g.size * g.th, 0], tm);
        break;
      case 'Do': {
        const r = forms[a[0]?.name];
        const x = pdf.get(r);
        if (x?.Subtype?.name === 'Image')
          out.pictured = Math.max(
            out.pictured ?? 0,
            (Math.abs(g.ctm[0]) + Math.abs(g.ctm[2])) * (Math.abs(g.ctm[1]) + Math.abs(g.ctm[3]))
          );
        else if (x?.Subtype?.name === 'Form' && deep < 8)
          await draw(
            pdf,
            await pdf.drawing(r, out),
            x.Resources ?? resources,
            times((pdf.get(x.Matrix) ?? [1, 0, 0, 1, 0, 0]).map(Number), g.ctm),
            out,
            fonts,
            deep + 1
          );
        break;
      }
      case 'BI': {
        const z = /\sEI(?=\s)/g;
        z.lastIndex = lex.at;
        const m = z.exec(source);
        lex.at = m ? z.lastIndex : source.length;
        break;
      } // an inline image
      default:
    }
  }
  return out;
}

const written = (s) =>
  s.startsWith('\xfe\xff')
    ? new TextDecoder('utf-16be').decode(toBytes(s.slice(2)))
    : western(toBytes(s));

/**
 * What people typed into the fields of a form, or onto the page itself, is kept apart from the page. This adds it to
 * the text of the page, in its place.
 */
async function addTyped(pdf, page, base, out, fonts) {
  const form = pdf.get(pdf.root()?.AcroForm) ?? {};
  const numbers = (x, usual) => {
    const list = (pdf.get(x) ?? []).map((v) => Number(pdf.get(v)));
    return list.length === usual.length && list.every(Number.isFinite) ? list : usual;
  };
  // the corners of a box after a transformation: left, low, right, high
  const corners = ([x0, y0, x1, y1], m) => {
    const all = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => times([1, 0, 0, 1, x, y], m));
    const [xs, ys] = [all.map((c) => c[4]), all.map((c) => c[5])];
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const above = (x, key) => { // fields inherit what they do not say themselves
    for (let n = 0; x && n < 20; n++, x = pdf.get(x.Parent)) if (x[key] !== undefined) return pdf.get(x[key]);
  };
  const from = out.length;
  for (const ref of pdf.get(page.Annots) ?? []) {
    const a = pdf.get(ref);
    const field = a?.Subtype?.name === 'Widget';
    if ((!field && a?.Subtype?.name !== 'FreeText') || pdf.get(a.F) & 34) continue; // 34: hidden, or not for the screen
    const rect = numbers(a.Rect, [0, 0, 0, 0]);
    const put = (t, line = 0) => {
      const [left, low, , high] = corners(rect, base);
      const size = Math.max(4, Math.min(10, 0.7 * (high - low)));
      const y = Math.max(low + 0.25 * size, high - 1.2 * size * (line + 1));
      out.push({ t, x: left + 2, y, w: 0.5 * size * t.length, size, turned: false });
    };
    if (field && above(a, 'FT')?.name === 'Btn') {
      const state = pdf.get(a.AS)?.name; // a button without a state is one to press
      if (state) put(state === 'Off' ? '☐' : '☒');
      continue;
    }
    const before = out.length;
    const look = pdf.get(a.AP)?.N;
    const x = pdf.get(look);
    if (look instanceof Ref && x && !(field && pdf.get(form.NeedAppearances))) {
      // the drawing is stretched so that it fills the place of the field
      const own = numbers(x.Matrix, [1, 0, 0, 1, 0, 0]);
      const [x0, y0, x1, y1] = corners(rect, [1, 0, 0, 1, 0, 0]);
      const [u0, v0, u1, v1] = corners(numbers(x.BBox, [0, 0, x1 - x0, y1 - y0]), own);
      const [sx, sy] = [(x1 - x0) / (u1 - u0 || 1), (y1 - y0) / (v1 - v0 || 1)];
      const place = times(times(own, [sx, 0, 0, sy, x0 - u0 * sx, y0 - v0 * sy]), base);
      await draw(pdf, await pdf.drawing(look, out), x.Resources ?? form.DR, place, out, fonts, 1);
    }
    const value = field ? above(a, 'V') : pdf.get(a.Contents);
    if (out.length === before && (typeof value === 'string' || Array.isArray(value)))
      [].concat(value).flatMap((v) => written(String(pdf.get(v))).split(/\r\n?|\n/)).forEach(put);
  }
  const typed = out.slice(from);
  if (!typed.length) return;
  // A blank on which something was typed is no longer a blank.
  const cut = (r) => {
    const at = (i) => r.x + (r.w * i) / r.t.length;
    const part = (i, k) => ({ ...r, t: r.t.slice(i, k), x: at(i), w: at(k) - at(i) });
    const parts = [];
    let start = 0;
    for (const m of r.t.matchAll(/_{3,}|^_+$/g)) {
      const end = m.index + m[0].length;
      const filled = (t) => Math.abs(t.y - r.y) < r.size && t.x < at(end) && t.x + t.w > at(m.index) && t.t.trim();
      if (!typed.some(filled)) continue;
      parts.push(part(start, m.index));
      start = end;
    }
    return start ? [...parts, part(start, r.t.length)].filter((x) => x.t) : [r];
  };
  out.splice(0, out.length, ...out.slice(0, from).flatMap(cut), ...typed);
}

/** Puts pieces of text into lines, each cut into cells where the gaps are wide. */
function linesOf(runs) {
  const sizes = runs
    .filter((r) => r.t.trim())
    .flatMap((r) => Array(Math.min(r.t.length, 200)).fill(r.size))
    .sort((a, b) => a - b);
  const usual = sizes[sizes.length >> 1] ?? 10;
  const lines = [];
  const down = (a, b) => b.y - a.y || a.x - b.x;
  // Small raised marks are placed after the ordinary text, so that they join the line they belong to.
  for (const r of runs.filter((x) => x.size >= 0.8 * usual).sort(down)) {
    const l = lines.findLast((x) => Math.abs(x.y - r.y) < 0.45 * Math.min(x.size, r.size));
    if (l) {
      l.runs.push(r);
      l.size = Math.max(l.size, r.size);
      l.end = Math.max(l.end, r.x + r.w);
    } else lines.push({ y: r.y, size: r.size, runs: [r], x: r.x, end: r.x + r.w });
  }
  for (const r of runs.filter((x) => x.size < 0.8 * usual).sort(down)) {
    const raised = (x) =>
      x.size > 1.25 * r.size &&
      r.y - x.y < 0.62 * x.size &&
      r.y - x.y > -0.3 * x.size &&
      r.x < x.end + x.size &&
      r.x > x.x - x.size;
    const l =
      lines.find((x) => Math.abs(x.y - r.y) < 0.12 * x.size) ??
      lines.find(raised) ??
      lines.find((x) => x.size <= 1.25 * r.size && Math.abs(x.y - r.y) < 0.45 * Math.min(x.size, r.size));
    if (l) {
      if (l.size > 1.25 * r.size && r.y - l.y > 0.12 * l.size && /^\s*\d{1,3}\s*$/.test(r.t)) r.t = ` [${r.t.trim()}] `;
      l.runs.push(r);
      l.end = Math.max(l.end, r.x + r.w);
    } else lines.push({ y: r.y, size: r.size, runs: [r], x: r.x, end: r.x + r.w });
  }
  const done = lines
    .sort((a, b) => b.y - a.y)
    .map((l) => {
      const cells = [];
      let end = null;
      for (const r of l.runs.sort((a, b) => a.x - b.x)) {
        const c = cells.at(-1);
        const gap = end === null ? 0 : r.x - end;
        const last = c?.runs.at(-1);
        // letters drawn twice to look bold
        if (last && last.t === r.t && Math.abs(r.x - last.x) < 0.08 * r.size) continue;
        if (!c || (gap > 1.7 * l.size && r.t.trim())) cells.push({ x: r.x, end: r.x + r.w, text: r.t, runs: [r] });
        else {
          c.text += (gap > 0.16 * l.size && !c.text.endsWith(' ') && !r.t.startsWith(' ') ? ' ' : '') + r.t;
          c.runs.push(r);
          if (r.t.trim()) c.end = r.x + r.w;
        }
        if (r.t.trim()) end = r.x + r.w;
      }
      const kept = cells.map((c) => ({ x: c.x, end: c.end, text: tidy(c.text) })).filter((c) => c.text);
      return {
        y: l.y,
        size: l.size,
        x: kept[0]?.x ?? 0,
        end: end ?? 0,
        cells: kept,
        text: kept.map((c) => c.text).join(' ')
      };
    })
    .filter((l) => l.text);
  const left = Math.min(...done.map((l) => l.x));
  const right = Math.max(...done.map((l) => l.end));
  return done.map((l) => ({ ...l, left, right }));
}

/**
 * Finds the empty strip between columns of running text. A table has such strips too, but its cells do not fill their
 * columns line after line.
 */
function gutter(lines) {
  if (lines.length < 12) return null;
  const { left, right } = lines[0];
  const width = right - left;
  const wide = (cells) => cells.reduce((n, c) => n + c.end - c.x, 0);
  let best = null;
  for (let g = left + 0.2 * width; g < left + 0.8 * width; g += width / 120) {
    let t = { both: 0, l: 0, r: 0, fl: 0, fr: 0 };
    const close = () => { // a stretch of lines that leaves the strip empty has ended
      const score = t.both + Math.min(t.l, t.r);
      const fill = Math.min(t.fl / (t.both + t.l || 1) / (g - left), t.fr / (t.both + t.r || 1) / (right - g));
      if (score >= 12 && fill > 0.68 && !(best?.score >= score)) best = { g, score };
      t = { both: 0, l: 0, r: 0, fl: 0, fr: 0 };
    };
    for (const l of lines) {
      const a = l.cells.filter((c) => c.end <= g + 1);
      const b = l.cells.filter((c) => c.x >= g - 1);
      if (a.length + b.length < l.cells.length) {
        close();
        continue;
      }
      if (a.length) t.fl += wide(a);
      if (b.length) t.fr += wide(b);
      t[a.length && b.length ? 'both' : a.length ? 'l' : 'r']++;
    }
    close();
  }
  return best?.g ?? null;
}
function layOut(runs, deep = 0) {
  const lines = linesOf(runs);
  const g = deep < 3 ? gutter(lines) : null;
  if (!g) return lines;
  const out = [];
  let band = [];
  const close = () => { // the lines between two that cross the strip are read column by column
    if (!band.length) return;
    const top = Math.max(...band.map((l) => l.y + 0.5 * l.size));
    const low = Math.min(...band.map((l) => l.y - 0.3 * l.size));
    const own = runs.filter((r) => r.y < top && r.y > low);
    out.push(...layOut(own.filter((r) => r.x < g - 1), deep + 1), ...layOut(own.filter((r) => r.x >= g - 1), deep + 1));
    band = [];
  };
  for (const l of lines)
    if (l.cells.some((c) => c.x < g - 2 && c.end > g + 2)) {
      close();
      out.push(l);
    } else band.push(l);
  close();
  return out;
}

const START =
  /^(?:[-•·*–]\s|[([]?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxlcIVXLC]{1,5})[)\].]\s|(?:section|article|clause|schedule|exhibit|annex)\s+[\dA-Z])/i;

export async function pdf(bytes) {
  if (!latin(bytes.subarray(0, 1024)).includes('%PDF')) throw new ReadError('this is not a PDF');
  const doc = await Pdf.open(bytes);
  const pages = [];
  const fonts = new Map();
  const unread = [];
  const partly = [];
  let lost = 0;
  let drawn = 0;
  const letters = (runs) => runs.reduce((n, r) => n + r.t.length, 0);
  const list = doc.pages();
  for (const p of list) {
    const parts = [].concat(doc.get(p.Contents) instanceof Array ? doc.get(p.Contents) : p.Contents ?? []);
    const box = (doc.get(p.MediaBox) ?? [0, 0, 612, 792]).map((v) => +doc.get(v));
    const turn = (((doc.get(p.Rotate) ?? 0) % 360) + 360) % 360;
    const out = [];
    out.lost = 0;
    let source = '';
    for (const c of parts) source += `${await doc.drawing(c, out)}\n`;
    const base = {
      90: [0, -1, 1, 0, 0, box[2]],
      180: [-1, 0, 0, -1, box[2], box[3]],
      270: [0, 1, -1, 0, box[3], 0]
    }[turn] ?? [1, 0, 0, 1, 0, 0];
    await draw(doc, source, p.Resources, base, out, fonts);
    const [wide, high] = [box[2] - box[0], box[3] - box[1]];
    const tall = turn % 180 ? wide : high;
    // A scan is one large picture. A court or an office may have printed a line at the top or the bottom of it.
    const scan = out.pictured > 0.3 * wide * high && letters(out.filter((r) => Math.abs(r.y / tall - 0.5) < 0.44)) < 12;
    await addTyped(doc, p, base, out, fonts);
    lost += out.lost;
    drawn += letters(out);
    if (scan) unread.push(pages.length + 1);
    else if (out.broken || (out.lost > 20 && out.lost > 0.05 * letters(out))) partly.push(pages.length + 1);
    pages.push(layOut(out.filter((r) => !r.turned && r.size > 0.5)));
  }
  if (!pages.length) throw new ReadError('no pages could be read from this PDF');
  const pictures = /\/Subtype\s*\/Image\b/.test(doc.s);
  if (!drawn && partly.length && !lost) throw new ReadError(DAMAGED);
  if (!drawn || (pictures && drawn < 12 * pages.length))
    throw new ReadError(
      pictures
        ? 'this PDF holds pictures of pages, not text. Run text recognition (OCR) on it first'
        : 'there is no text in this PDF'
    );
  if (lost > drawn)
    throw new ReadError(
      'the fonts in this PDF do not say which letters they draw. Print it to a new PDF or run OCR on it'
    );
  return {
    blocks: blocksOf(pages),
    facts: { pages: pages.length, unread, ...(partly.length && { partly }), ...(list.missing && { missing: list.missing }) }
  };
}

function blocksOf(pages) {
  // Lines that return on most pages at the same height are headers and footers. "Page 3 of 12" counts as the same line
  // every time.
  const key = (l) => `${l.text.replace(/\d+/g, '#')}@${Math.round(l.y / 6)}`;
  const count = new Map();
  const blocks = [];
  if (pages.length > 2)
    for (const p of pages)
      for (const k of new Set([...p.slice(0, 3), ...p.slice(-3)].map(key))) count.set(k, (count.get(k) ?? 0) + 1);
  let table = 0;
  let buf = null;
  let inTable = null;
  const flush = () => {
    if (buf) blocks.push({ at: `page ${buf.page}, paragraph ${buf.n}`, text: tidy(buf.text) });
    buf = null;
  };
  pages.forEach((all, pi) => {
    const page = pi + 1;
    const lines = all.filter(
      (l) =>
        !(count.get(key(l)) > Math.max(2, pages.length * 0.5)) &&
        !/^(?:page\s+)?\W*\d{1,4}\W*(?:of\s+\d+)?$/i.test(l === all[0] || l === all.at(-1) ? l.text : 'x')
    );
    const gaps = lines
      .slice(1)
      .map((l, i) => (lines[i].y - l.y) / l.size)
      .filter((v) => v > 0.6 && v < 3)
      .sort((a, b) => a - b);
    const step = gaps[Math.floor(gaps.length * 0.3)] ?? 1.2;
    let n = 0;
    lines.forEach((l, i) => {
      const prev = lines[i - 1];
      const next = lines[i + 1];
      const columns =
        l.cells.length > 1 &&
        !(
          l.cells.length === 2 &&
          /^(?:\(?[\da-zA-Z.]{1,6}[).]?|[•·–-])$/.test(l.cells[0].text) &&
          !/^[\s$€£₹(]*[\d,.]+/.test(l.cells[1].text)
        );
      const near = (x) =>
        x &&
        Math.abs(x.y - l.y) < 3.2 * l.size &&
        x.cells.length > 1 &&
        x.cells.some((c) => l.cells.some((d) => Math.abs(c.x - d.x) < 14));
      if (columns && (inTable || near(next) || /[$€£₹%]|\d[\d,.]*$/.test(l.text))) {
        flush();
        if (!inTable || inTable.page !== page || !(near(prev) || prev?.cells.length === 1))
          inTable = { n: ++table, r: 0, page };
        const cells = l.cells.map((c) => ({ text: c.text }));
        // a currency sign in a column of its own
        for (let k = 0; k < cells.length - 1; k++)
          if (/^[$€£₹(]+$/.test(cells[k].text)) {
            cells[k + 1].text = cells[k].text + cells[k + 1].text;
            cells.splice(k--, 1);
          }
        blocks.push({
          at: `page ${page}, table ${inTable.n}, row ${++inTable.r}`,
          table: `p${inTable.n}`,
          row: inTable.r,
          cells,
          text: cells.map((c) => c.text).join(' | ')
        });
        return;
      }
      inTable = null;
      // a new page or a new column
      const text = l.cells.map((c) => c.text).join(' ');
      const short = prev && prev.end < prev.right - 0.25 * (prev.right - prev.left);
      const gap = prev ? (prev.y - l.y) / l.size : 9;
      const turn = i === 0 || gap < -1;
      // A paragraph goes on when the line follows closely, or over a page break when the sentence has not ended.
      const goes =
        buf &&
        !/\.{4,}\s*[\divxlc]+$/i.test(buf.text) &&
        (
          turn
            ? !/[.:;!?]["”)]?$/.test(buf.text) && !START.test(text)
            : gap < step * 1.35 &&
                Math.abs(prev.size - l.size) < 0.12 * l.size &&
                !(START.test(text) && (short || gap > step * 1.12 || /[.:;,!?)"”]$/.test(buf.text))) &&
                !(short && /[.:;!?]["”)]?$/.test(buf.text))
        );
      if (goes)
        buf.text = /[a-z]-$/.test(buf.text) && /^[a-z]/.test(text)
          ? buf.text.slice(0, -1) + text
          : `${buf.text} ${text}`;
      else {
        flush();
        if (i === 0) n = 0;
        buf = { page, n: ++n, text };
      }
    });
  });
  flush();
  return blocks;
}
