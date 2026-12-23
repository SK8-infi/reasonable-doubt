// Reads the public task documents of Harvey LAB (MIT licence) straight into text. The office files are never saved.
import { DatabaseSync } from 'node:sqlite';
import { read } from '../src/read/index.js';

const COMMIT = '7be41d57fd5a6e97b5f246a029e810f83d09cd96';
export const RAW = `https://raw.githubusercontent.com/harveyai/harvey-labs/${COMMIT}/tasks/`;

export function store(path) {
  const db = new DatabaseSync(path);
  db.exec(
    'pragma busy_timeout=60000; create table if not exists doc(task text, name text, json text, primary key(task,name))'
  );
  return db;
}
export async function fetchDocs(db, paths, width = 16) {
  const put = db.prepare('insert or replace into doc values(?,?,?)');
  const have = db.prepare('select 1 from doc where task=? and name=?');
  const bad = [];
  const queue = paths.filter((p) => {
    const [t, n] = p.split('/documents/');
    return !have.get(t, n);
  });
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let p; (p = queue.pop());) {
        const [task, name] = p.split('/documents/');
        try {
          const r = await fetch(RAW + p.split('/').map(encodeURIComponent).join('/'), {
            signal: AbortSignal.timeout(40000)
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          put.run(task, name, JSON.stringify(await read(name, new Uint8Array(await r.arrayBuffer()))));
        } catch (e) {
          bad.push(`${p}: ${e.message}`);
        }
      }
    })
  );
  return bad;
}
export const load = (db, task) =>
  db.prepare('select json from doc where task=? order by name').all(task).map((r) => JSON.parse(r.json));
