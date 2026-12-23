import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (path) => JSON.parse(readFileSync(new URL(`../research/${path}`, import.meta.url), 'utf8'));
const answers = load('readers/answers.json');
const rulings = load('readers/rulings.json');
const LABEL = { true: 'real', false: 'innocent' };

/** The labels as they are published now, by part and number. */
const labels = {
  finds: new Map(
    [1, 2, 3, 4].flatMap((round) =>
      load(`labels/sources-v${round}.json`).map((x) => [`${round}.${x.n}`, LABEL[x.label] ?? x.label]))
  ),
  outcomes: new Map(load('labels/outcomes.json').map((x) => [`${x.round}.${x.n}`, x.outcome]))
};

test('every objection of another reader has an answer', () => {
  for (const part of ['finds', 'outcomes', 'memos'])
    for (const c of answers[part])
      for (const reader of Object.keys(answers.readers))
        if (c[reader] && c[reader].answer !== c.claude)
          assert.ok(rulings.some((r) => r.part === part && r.id === c.id), `${part} ${c.id}`);
});

test('the answers to the other readers say what the published labels say', () => {
  for (const r of rulings.filter((x) => labels[x.part]))
    assert.equal(labels[r.part].get(r.id), r.label, `${r.part} ${r.id}`);
});

test('a label only differs from the one before the comparison if an answer says why', () => {
  for (const part of ['finds', 'outcomes'])
    for (const c of answers[part]) {
      const now = labels[part].get(c.id);
      if (now === undefined || now === c.claude) continue;
      assert.equal(rulings.find((r) => r.part === part && r.id === c.id)?.was, c.claude, `${part} ${c.id}`);
    }
});

test('the page of evidence and the labels hold the same errors with the same outcomes', () => {
  const shown = new Map(load('evidence.json').map((e) => [e.id, e.outcome]));
  assert.deepEqual([...shown].sort(), [...labels.outcomes].sort());
  assert.equal(shown.size, [...labels.finds.values()].filter((label) => label === 'real').length);
});
