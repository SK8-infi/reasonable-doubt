// "From $1.2 to $1.5 million": a word such as "million" is written once and meant for several figures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quantities } from '../src/quantity.js';
import { examine } from '../src/examine.js';
import { fromText } from '../src/index.js';
import { verify } from '../src/kernel.js';
import { each, quiet, titles } from './sentences.js';

const values = (text) => quantities(text).map((q) => q.value);

test('a word behind the last figure belongs to those before it', () => {
  assert.deepEqual(values('from $1.2 to $1.5 million'), [1.2e6, 1.5e6]);
  assert.deepEqual(values('$2, $3 and $4 million'), [2e6, 3e6, 4e6]);
  assert.deepEqual(values('2.5 and 7.5 million shares'), [2.5e6, 7.5e6]);
  assert.deepEqual(values('from £4.2 to £4.6 billion'), [4.2e9, 4.6e9]);
  assert.deepEqual(values('20, 30 and 50%'), [0.2, 0.3, 0.5]);
  // a sum of dollars and cents has two decimals, so this one lacks its word
  assert.deepEqual(values('$29.2 million and $2.2 in shares'), [29.2e6, 2.2e6]);
});

test('and it does not when the two are of another order', () => {
  assert.deepEqual(values('from $500 to $1 million'), [500, 1e6]);
  assert.deepEqual(values('from $50 to $5 million'), [50, 5e6]);
  assert.deepEqual(values('$5 million and $2.50 per share'), [5e6, 2.5]);
  assert.deepEqual(values('$5 million and $2.5 per unit'), [5e6, 2.5]);
  assert.deepEqual(values('$1,200 and $3 million'), [1200, 3e6]);
});

test('sentences in shorthand that are right', () =>
  quiet(
    [
      'Revenue was $31.4 million, consisting of $29.2 and $2.2 million.',
      'Gains were $31.4 million, comprised of $29.2 million of unrealized gains and $2.2 of realized gains.',
      'We raised $30 million, consisting of $20 in equity and $10 in debt.',
      'Costs of $5.5 million ($3.2 million for fees and $2.3 for travel) were paid.',
      'Profit rose from $1.2 to $1.5 million, an increase of $0.3 million.',
      'Profit rose from $1.2 to $1.5 million, an increase of 25%.',
      'Revenue fell from $10.5 to $9.8 million, a decrease of $0.7 million.',
      'A fee of 10% on sales of $5.5 million is $0.55.',
      'The company has 2.5 and 7.5 million shares, 10 million shares in total.',
      'The loan of $4.5 million is split into $3 and $1.5 million.',
      'Two payments of $1.5 million each come to $3.',
      'He owns 40% of the $10 million fund, or $4.',
      'The purchase price of $31.4 million less the debt of $2.2 leaves $29.2 million.',
      'Damages of $7.5m: $5.25 for lost profits, $1.5 for costs and $0.75 for interest.',
      'Four payments of $2.5 million each, $10 in all.',
      'The claim is for $1.1 billion: $700 and $400 million.',
      'The settlement of £3.5m comprises £2 and £1.5m.'
    ].map((s) => [s, 'the word is written once'])
  ));

test('a mistake in shorthand is found all the same', () =>
  each([
    [
      'Profit rose from $1.2 to $1.5 million, an increase of 35%.',
      'From $1.2 to $1.5 million is a rise of 25%, not 35%'
    ],
    [
      'Revenue was $33.4 million, consisting of $29.2 and $2.2 million.',
      '$29.2 + $2.2 million is $31,400,000, not $33.4 million'
    ],
    [
      'The three tranches are $2, $3 and $4 million, so $10 million in total.',
      '$2 + $3 + $4 million is $9,000,000, not $10 million'
    ],
    [
      'Damages of $7.5m: $5.25m for lost profits, $1.5m for costs and $0.95m for interest.',
      '$5.25m + $1.5m + $0.95m is $7,700,000, not $7.5m'
    ],
    ['We raised $30 million, consisting of $20 in equity and $15 in debt.', '$20 + $15 is $35, not $30 million']
  ]));

test('the kernel does not count what fits once every figure has its word', () => {
  const memo = (whole) =>
    fromText('memo.md', `We raised ${whole} million, consisting of $20 in equity and $15 in debt.`);
  const wrong = memo('$30');
  const [d] = examine([wrong]).doubts;
  assert.equal(verify(d, [wrong]).ok, true);
  const right = memo('$35');
  const claim = JSON.parse(JSON.stringify(d).replaceAll('$30', '$35'));
  const said = verify(claim, [right]);
  assert.equal(said.ok, false);
  assert.match(said.why, /add up once "million" is read with all of them/);
});

test('a real price for one piece stays what it is', () => {
  assert.deepEqual(titles('He was paid $5 million and $2.5 per unit sold.'), []);
  assert.deepEqual(titles('10 units at $2.50 each cost $35.'), ['10 × $2.50 is $25, not $35']);
});
