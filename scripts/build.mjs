// Turns the pages in web/ into single files in docs/, with every style sheet and every module inside. They work without
// a server and without a connection.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PROVIDERS } from '../src/model/client.js';

const root = path.resolve(import.meta.dirname, '..');
const idOf = (file) => path.relative(root, file).split(path.sep).join('/');
const listed = (names) => names.split(',').map((x) => x.trim()).filter(Boolean);

// What the bundled modules run in. A module is run when it is first used, and only once.
const LOADER = `const $all = new Map();
const $define = (id, make) => $all.set(id, { make });
const $use = (id) => { const m = $all.get(id); return (m.out ??= m.make()); };`;

/**
 * Turns ES modules into one plain script. It knows only the import and export forms this project uses, and stops at any
 * other.
 */
export async function bundle(entry) {
  const done = new Map();
  const out = [];
  const add = async (file) => {
    if (done.has(file)) {
      if (!done.get(file)) throw new Error(`Modules import each other in a circle at ${file}`);
      return done.get(file);
    }
    done.set(file, null);
    const id = idOf(file);
    const names = []; // what the module exports: a name, and the expression that gives it
    let code = await fs.readFile(file, 'utf8');
    const other = async (spec) => {
      if (!spec.startsWith('.')) throw new Error(`${id} imports ${spec}, which a browser does not have`);
      return JSON.stringify(await add(path.resolve(path.dirname(file), spec)));
    };
    const swap = async (form, by) => {
      for (const m of [...code.matchAll(form)]) code = code.replace(m[0], await by(m));
    };
    // import { a, b as c } from './x.js'
    await swap(/^import\s+(\{[^}]*\})\s+from\s+'([^']+)';?/gm, async (m) => {
      return `const ${m[1].replace(/\s+as\s+/g, ': ')} = $use(${await other(m[2])});`;
    });
    // import './x.js'
    await swap(/^import\s+'([^']+)';?/gm, async (m) => `$use(${await other(m[1])});`);
    // export { a, b } from './x.js'
    await swap(/^export\s+\{([^}]*)\}\s+from\s+'([^']+)';?/gm, async (m) => {
      const from = await other(m[2]);
      names.push(...listed(m[1]).map((x) => [x, `$use(${from}).${x}`]));
      return '';
    });
    // await import('./x.js')
    await swap(/\bimport\('([^']+)'\)/g, async (m) => `Promise.resolve($use(${await other(m[1])}))`);
    // export { a, b }
    await swap(/^export\s+\{([^}]*)\};?/gm, async (m) => {
      names.push(...listed(m[1]).map((x) => [x, x]));
      return '';
    });
    // export function a() {}, export const b = 1
    await swap(/^export\s+((?:async\s+)?function\*?|const|let|class)\s+([\w$]+)/gm, async (m) => {
      names.push([m[2], m[2]]);
      return `${m[1]} ${m[2]}`;
    });
    const unknown = /^\s*(?:import|export)\s.*/m.exec(code);
    if (unknown) throw new Error(`${id} has an import or export this script does not know: ${unknown[0]}`);
    const result = names.map(([name, from]) => (name === from ? name : `${name}: ${from}`)).join(', ');
    out.push(`$define(${JSON.stringify(id)}, () => {\n${code}\nreturn { ${result} };\n});`);
    done.set(file, id);
    return id;
  };
  const id = await add(path.resolve(root, entry));
  return `(() => {\n'use strict';\n${LOADER}\n${out.join('\n')}\nreturn $use(${JSON.stringify(id)});\n})()`;
}

/**
 * What the browser lets a finished page do: run the script that stands in it, and connect to nobody but the language
 * models that the page offers. So "nothing is uploaded" is not only a promise.
 */
function policy(html) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, js]) => `'sha256-${createHash('sha256').update(js).digest('base64')}'`
  );
  const models = [...html.matchAll(/<option value="(\w+)">/g)].map(([, name]) => new URL(PROVIDERS[name].url).origin);
  const rules = {
    'default-src': [],
    'script-src': scripts,
    'style-src': ["'unsafe-inline'"],
    'img-src': ['data:'],
    'connect-src': models,
    'base-uri': [],
    'form-action': []
  };
  const lines = Object.entries(rules).map(([name, from]) => `${name} ${from.join(' ') || "'none'"}`);
  return `<meta http-equiv="Content-Security-Policy" content="${lines.join('; ')}">`;
}

/** Puts the style sheets and the scripts that a page names into the page itself. */
export async function inline(html) {
  let out = html;
  for (const [tag, name] of html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)) {
    const css = await fs.readFile(path.join(root, 'web', name), 'utf8');
    out = out.replace(tag, () => `<style>\n${css}</style>`);
  }
  for (const [tag, name] of html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)) {
    const js = await bundle(`web/${name}`);
    out = out.replace(tag, () => `<script>\n${js.replace(/<\/(script)/gi, '<\\/$1')}\n</script>`);
  }
  return out.replace('<meta charset="utf-8">', (meta) => `${meta}\n${policy(out)}`);
}
export const page = async (name = 'index.html') => inline(await fs.readFile(path.join(root, 'web', name), 'utf8'));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await fs.mkdir(path.join(root, 'docs'), { recursive: true });
  for (const name of ['index.html', 'doubt-test.html', '404.html']) {
    const text = await page(name);
    await fs.writeFile(path.join(root, 'docs', name), text);
    console.log(`docs/${name}, ${Math.round(text.length / 1024)} KB, everything included`);
  }
}
