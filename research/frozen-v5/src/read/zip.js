// Word, Excel and PowerPoint files are ZIP archives. This reads them with nothing but the platform's own inflate,
// so the same code runs in Node and in a browser tab.
const MOST = 400 * 1024 * 1024; // refuse archives that unpack to more than this
export class ReadError extends Error {}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
/** The checksum that a ZIP archive keeps of every file in it. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const x of bytes) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function unzip(bytes) {
  // Word and Excel put a file with a password into the container of their old formats, not into a ZIP archive.
  if ([0xd0, 0xcf, 0x11, 0xe0].every((x, i) => bytes[i] === x))
    throw new ReadError(
      new TextDecoder('utf-16le').decode(bytes).includes('EncryptedPackage')
        ? 'this file is protected with a password. Open it, take the password off and save it again'
        : 'this is an old Office file under a new name. Open it and save it in the new format'
    );
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf8 = new TextDecoder();
  let e = bytes.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new ReadError('this is not a readable Office file');
  const files = new Map();
  let p = v.getUint32(e + 16, true);
  let room = MOST;
  for (let n = v.getUint16(e + 10, true); n > 0 && p + 46 <= bytes.length && v.getUint32(p, true) === 0x02014b50; n--) {
    const name = v.getUint16(p + 28, true);
    const extra = v.getUint16(p + 30, true);
    const note = v.getUint16(p + 32, true);
    files.set(utf8.decode(bytes.subarray(p + 46, p + 46 + name)), {
      flags: v.getUint16(p + 8, true),
      method: v.getUint16(p + 10, true),
      sum: v.getUint32(p + 16, true),
      size: v.getUint32(p + 20, true),
      full: v.getUint32(p + 24, true),
      at: v.getUint32(p + 42, true)
    });
    p += 46 + name + extra + note;
  }
  return {
    names: [...files.keys()],
    has: (name) => files.has(name),
    async text(name) {
      const f = files.get(name);
      if (!f) return null;
      if (f.flags & 1) throw new ReadError('this file is protected with a password');
      if ((room -= f.full) < 0) throw new ReadError('this file unpacks to an unreasonable size');
      const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
      const raw = bytes.subarray(start, start + f.size);
      if (f.method !== 0 && f.method !== 8)
        throw new ReadError(`this file is packed in an unusual way (${f.method}). Open it and save it again`);
      const data = f.method ? (await inflate(raw, f.full + 1)).data : raw;
      // Half a contract would look like a contract without doubts.
      if (crc32(data) !== f.sum)
        throw new ReadError(`this file is damaged (in ${name}). Open it, let it be repaired and save it again`);
      return utf8.decode(data);
    }
  };
}

/**
 * Inflates raw deflate data, stopping at a size limit so that a hostile file cannot fill the memory. If the data breaks
 * off or turns into nonsense, what was readable up to that point comes back, marked as `broken`.
 */
export async function inflate(raw, most = 64 * 1024 * 1024) {
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let size = 0;
  let broken = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > most) throw new ReadError('this file unpacks to an unreasonable size');
      parts.push(value);
    }
  } catch (e) {
    if (e instanceof ReadError) throw e;
    // Bytes that follow the end of the data do no harm. Every browser has its own words for them.
    broken = !/trailing|junk|extra|after the end/i.test(e.message);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const x of parts) {
    out.set(x.subarray(0, size - at), at);
    at += x.length;
  }
  return { data: out, broken };
}
