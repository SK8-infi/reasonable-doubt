import test from 'node:test';
import assert from 'node:assert/strict';
import { wordsToNumber, nearNumberWord, WORDS } from '../src/words.js';

const good = {
  'thirty': 30,
  'forty-five': 45,
  'forty‑five': 45,
  'forty ‑five': 45,
  'Forty\u00adthree': 43,
  'one hundred, twenty': 120,
  'one hundred and twenty': 120,
  'Nine Hundred Fifteen Thousand Nine Hundred Twelve': 915912,
  'Five Million Two Hundred Thousand': 5200000,
  'twenty five hundred': 2500,
  'a hundred': 100,
  'three hundred eleven million six hundred and seventy-two thousand, seven hundred and thirty': 311672730,
  'two thousand and five': 2005,
  'one million seven thousand': 1007000,
  'one and one-half': 1.5,
  'two and three-quarters': 2.75,
  'one-half': 0.5,
  'two-thirds': 2 / 3,
  'one-third': 1 / 3,
  'fifteenth': 15,
  'thirty-first': 31,
  'one hundred twentieth': 120,
  'ninetieth': 90,
  'two crore fifty lakh': 25000000,
  'zero': 0,
  'fourty five': 45
};
for (const [text, value] of Object.entries(good))
  test(`reads "${text}"`, () => assert.ok(Math.abs(wordsToNumber(text) - value) < 1e-9, `${wordsToNumber(text)}`));

for (const text of [
  'one hundred eight seven', 'nineteen ninety nine', 'four, five', 'thirty forty', 'two thousand million', 'five ten',
  'zero one', ''
])
  test(`refuses "${text}"`, () => assert.equal(wordsToNumber(text), null));

test('every whole number up to 9,999 survives a round trip', () => {
  const U = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' '
  );
  const T = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const say = (n) =>
    n < 20
      ? U[n]
      : n < 100
        ? T[Math.floor(n / 10)] + (n % 10 ? '-' + U[n % 10] : '')
        : n < 1000
          ? `${U[Math.floor(n / 100)]} hundred${n % 100 ? ' and ' + say(n % 100) : ''}`
          : `${say(Math.floor(n / 1000))} thousand${n % 1000 ? ', ' + say(n % 1000) : ''}`;
  for (let n = 0; n < 10000; n++) assert.equal(wordsToNumber(say(n)), n, say(n));
});

test('the pattern takes the whole run of number words', () =>
  assert.equal(
    new RegExp(WORDS, 'i').exec('not less than one hundred and twenty (120) days')[0],
    'one hundred and twenty'
  ));
test('spots misspelt number words', () => {
  assert.ok(nearNumberWord('forth'));
  assert.ok(nearNumberWord('thirthy'));
  assert.ok(!nearNumberWord('least'));
  assert.ok(!nearNumberWord('than'));
});
test('fractions of a percent', () => {
  assert.equal(wordsToNumber('twenty-five hundredths'), 0.25);
  assert.equal(wordsToNumber('one-tenth'), 0.1);
  assert.equal(wordsToNumber('three-eighths'), 0.375);
});
