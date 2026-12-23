// Word, Excel and PowerPoint files are ZIP archives. This reads them with nothing but the platform's own inflate,
// so the same code runs in Node and in a browser tab.
const MOST = 400 * 1024 * 1024; // refuse archives that unpack to more than this
export class ReadError extends Error {}

export function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), utf8 = new TextDecoder();
  let e = bytes.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new ReadError('this is not a readable Office file');
  const files = new Map();
  let p = v.getUint32(e + 16, true), room = MOST;
  for (let n = v.getUint16(e + 10, true); n > 0 && p + 46 <= bytes.length && v.getUint32(p, true) === 0x02014b50; n--) {
    const name = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), note = v.getUint16(p + 32, true);
    files.set(utf8.decode(bytes.subarray(p + 46, p + 46 + name)), { flags: v.getUint16(p + 8, true), method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) });
    p += 46 + name + extra + note;
  }
  return {
    names: [...files.keys()],
    has: (name) => files.has(name),
    async text(name) {
      const f = files.get(name);
      if (!f) return null;
      if (f.flags & 1) throw new ReadError('this file is password protected');
      if ((room -= f.full) < 0) throw new ReadError('this file unpacks to an unreasonable size');
      const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = bytes.subarray(start, start + f.size);
      if (f.method === 0) return utf8.decode(raw);
      if (f.method !== 8) throw new ReadError(`unsupported compression (${f.method})`);
      return utf8.decode(await inflate(raw, 'deflate-raw', f.full + 1));
    },
  };
}

/** Inflates bytes, stopping at a size limit so that a hostile file cannot fill the memory. */
export async function inflate(raw, format = 'deflate', most = 64 * 1024 * 1024) {
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream(format)).getReader(), parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > most) throw new ReadError('this file unpacks to an unreasonable size');
      parts.push(value);
    }
  } catch (e) {
    if (e instanceof ReadError || !size) throw e; // keep what was readable from a slightly damaged stream
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const x of parts) { out.set(x.subarray(0, size - at), at); at += x.length; }
  return out;
}
