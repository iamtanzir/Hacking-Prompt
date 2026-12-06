// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPECTED_END,
  EXPECTED_PREFIX,
  renderExpected,
  replaceExpected
} from '../portable-readme-lib.mjs';

const sample = {
  cases: 55,
  multiTurn: 2,
  tools: 43,
  controls: 43,
  signals: 166,
  techniques: 17,
  packs: 3
};

test('the sentence carries every count the bundle prints', () => {
  const sentence = renderExpected(sample);
  assert.equal(sentence.startsWith(`${EXPECTED_PREFIX} `), true);
  assert.equal(sentence.endsWith(EXPECTED_END), true);
  assert.match(sentence, /`55 cases \(2 multi-turn\)`/);
  assert.match(sentence, /`166 detection signals`/);
  assert.match(sentence, /`17 ATT&CK techniques`, 3 packs and/);
});

test('the same counts render the same sentence, so --check is stable', () => {
  assert.equal(renderExpected(sample), renderExpected({ ...sample }));
  assert.notEqual(renderExpected(sample), renderExpected({ ...sample, signals: 160 }));
});

test('replacing the sentence leaves the rest of the README alone', () => {
  const readme = `# Title\n\n${EXPECTED_PREFIX} \`old\` and\n${EXPECTED_END}\n\ntail\n`;
  const next = replaceExpected(readme, renderExpected(sample));
  assert.equal(next.startsWith('# Title\n\n' + EXPECTED_PREFIX), true);
  assert.equal(next.endsWith('\n\ntail\n'), true);
  assert.equal(next.includes('`old`'), false);
  assert.equal(replaceExpected(next, renderExpected(sample)), next, 'a second pass is a no-op');
});

test('a missing, duplicated or unterminated sentence is an error, not a silent edit', () => {
  assert.throws(() => replaceExpected('# no sentence\n', 'x'), /needs/);
  const twice = `${EXPECTED_PREFIX} a\n${EXPECTED_END}\n${EXPECTED_PREFIX} b\n${EXPECTED_END}\n`;
  assert.throws(() => replaceExpected(twice, 'x'), /more than once/);
  assert.throws(() => replaceExpected(`${EXPECTED_PREFIX} a\n`, 'x'), /must end with/);
});
