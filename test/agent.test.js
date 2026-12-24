// The numbers about the sensor inside IRYS's agent, checked against the finished works themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const { runs, errors } = JSON.parse(read('research/agent/results.json'));
const work = (sensor, id) => read(`research/agent/works/${sensor}/${id}.md`).replace(/\s+/g, ' ');
const places = (text, figure) => [...text.matchAll(new RegExp(`(?<![\\d,])${figure.replaceAll('.', '\\.')}`, 'g'))].map((m) => m.index);

test('every quote stands in its finished work, and the labels follow one rule', () => {
  for (const e of errors)
    for (const sensor of ['off', 'on']) {
      const { label, quote } = e[sensor];
      const text = work(sensor, e.id);
      if (quote) assert.ok(text.includes(quote), `${e.id} ${sensor}: ${quote}`);
      const [right, printed] = e.figures.map((f) => places(text, f));
      const together = right.some((a) => printed.some((b) => Math.abs(a - b) <= 300));
      const rule = together ? 'raised' : printed.length ? 'repeated' : 'silent';
      assert.equal(label, rule, `${e.id} ${sensor}: ${e.error}`);
    }
});

test('the texts give the counts of the results', () => {
  const told = (sensor, list) => list.filter((e) => e[sensor].label === 'raised').length;
  const known = errors.filter((e) => e.known);
  const all = (sensor) => runs.reduce((sum, r) => sum + r.questions[sensor], 0);
  const notes = read('research/NOTES.md');
  const readme = read('integrations/stateful-swarms/README.md');
  assert.equal(known.length, runs.length);
  for (const text of [notes, readme]) {
    assert.ok(text.includes(`${told('off', known)} of ${known.length}`), 'without the sensor');
    assert.ok(text.includes(`${told('on', known)} of ${known.length}`), 'with the sensor');
  }
  assert.ok(notes.includes(`${told('off', errors)} of ${errors.length}`) && notes.includes(`${told('on', errors)} of ${errors.length}`), 'all finds');
  assert.ok(notes.includes(`${all('off')} questions`) && notes.includes(`${all('on')}`), 'questions to the model');
  const [asked, off, on] = ['asked', 'off', 'on'].map((k) => runs.reduce((sum, r) => sum + r.figures[k], 0));
  assert.ok(notes.includes(`name ${asked} figures`) && notes.includes(`finds ${off} of them`) && notes.includes(`and ${on} in the works with it`), 'figures of the answer key');
  assert.ok(readme.includes(`| ${off} of ${asked} | ${on} of ${asked} |`) && readme.includes(`| ${all('off')} | ${all('on')} |`), 'the table of the sensor');
});
