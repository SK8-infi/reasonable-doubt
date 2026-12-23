// Fingerprint of the checking engine: every file that `examine` and the readers load, and nothing else (not the
// reports, the page or the AI part).
//   node scripts/seal.mjs                       prints the fingerprint of src/
//   node scripts/seal.mjs research/frozen-v2    says whether src/ is still the engine that was tested there
//   node scripts/seal.mjs --freeze DIR          copies the engine to DIR and writes its fingerprint next to it
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const START = ['src/examine.js', 'src/read/index.js'];

export function engine(base = root) {
  const files = new Set();
  const todo = START.map((f) => join(base, f));
  while (todo.length) {
    const f = todo.pop();
    if (files.has(f)) continue;
    files.add(f);
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:from\s+|import\(\s*|import\s+)['"](\.[^'"]+)['"]/g))
      todo.push(resolve(dirname(f), m[1]));
  }
  const list = [...files].map((f) => relative(base, f).replaceAll('\\', '/')).sort();
  const hash = createHash('sha256');
  // Line endings differ between machines, so they do not count.
  for (const f of list) hash.update(`${f}\n${readFileSync(join(base, f), 'utf8').replaceAll('\r\n', '\n')}\n`);
  return { files: list, hash: hash.digest('hex') };
}

/** A file without comments and layout. It stays the same when its lines are only broken in other places. */
const bare = (text) =>
  text.replace(/^\s*\/\*\*?[^]*?\*\/|(?:^|\s)\/\/.*$/gm, '').replace(/\b(?:const|let)\b|[\s(),;]+/g, '');
const textOf = (base, f) =>
  existsSync(join(base, f)) ? readFileSync(join(base, f), 'utf8').replaceAll('\r\n', '\n') : '';

function freeze(folder) {
  const dir = resolve(folder);
  const { files, hash } = engine();
  if (existsSync(join(dir, 'SEAL.json'))) throw new Error(`${folder} already holds a frozen engine`);
  for (const f of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    cpSync(join(root, f), join(dir, f));
  }
  const seal = { sha256: hash, frozen: new Date().toISOString(), files };
  writeFileSync(join(dir, 'package.json'), '{ "type": "module", "private": true }\n');
  writeFileSync(join(dir, 'SEAL.json'), `${JSON.stringify(seal, null, 2)}\n`);
  console.log(`Frozen: ${files.length} files, SHA-256 ${hash}`);
}

/** Compares src/ with a frozen engine. Returns the exit code: 0 the same, 1 changed, 2 nothing to compare with. */
function compare(folder) {
  const dir = resolve(folder);
  if (!existsSync(join(dir, 'SEAL.json'))) {
    console.log(`There is no SEAL.json in ${folder}.`);
    console.log('The first engine was frozen before this script existed; its fingerprint is in HASH.txt.');
    return 2;
  }
  const seal = JSON.parse(readFileSync(join(dir, 'SEAL.json'), 'utf8'));
  const frozen = engine(dir);
  const now = engine();
  if (frozen.hash !== seal.sha256) {
    console.log(`The frozen engine in ${folder} is not the one that was sealed.`);
    return 2;
  }
  if (now.hash === seal.sha256) {
    console.log(`src/ is the engine that was tested: ${now.files.length} files, SHA-256 ${now.hash}`);
    return 0;
  }
  const all = [...new Set([...frozen.files, ...now.files])];
  const changed = all.filter((f) => bare(textOf(dir, f)) !== bare(textOf(root, f)));
  console.log(`The frozen engine is intact: ${frozen.files.length} files, SHA-256 ${seal.sha256}`);
  console.log(`Since that test (${seal.frozen.slice(0, 10)}) src/ has changed in:`);
  for (const f of changed) console.log(`  ${f}`);
  console.log(`The other ${all.length - changed.length} files differ at most in layout and comments.`);
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [a, b] = process.argv.slice(2);
  if (a === '--freeze') freeze(b);
  else if (a) process.exitCode = compare(a);
  else {
    const { files, hash } = engine();
    console.log(`${hash}  ${files.length} files\n${files.join('\n')}`);
  }
}
