// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLock,
  CARD,
  fingerprint,
  formatLock,
  pngProblems,
  pngSize,
  PNG_SIGNATURE,
  verify
} from '../assets-lib.mjs';

/**
 * A PNG header is all this guard reads, so a 33-byte fixture is enough: signature, IHDR
 * length, the chunk name, width, height, and the five fields that follow the dimensions.
 * @param {number} width
 * @param {number} height
 * @param {number} [filler] extra bytes, to move the hash and the size around
 * @returns {Buffer}
 */
const pngFixture = (width, height, filler = 0) => {
  const header = Buffer.alloc(33);
  PNG_SIGNATURE.copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write('IHDR', 12, 'latin1');
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  header[24] = 8;
  header[25] = 6;
  return Buffer.concat([header, Buffer.alloc(filler, 0x20)]);
};

const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640"></svg>\n');
const png = pngFixture(CARD.width, CARD.height, 2048);
const editedSvg = Buffer.from(svg.toString('utf8').replace('</svg>', '</svg>\n<!-- new colour -->'));
const lock = buildLock({ svg, png });

test('the PNG header is read without a decoder', () => {
  assert.deepEqual(pngSize(png), { width: 1280, height: 640 });
  assert.deepEqual(pngSize(pngFixture(640, 320)), { width: 640, height: 320 });
  assert.equal(pngSize(Buffer.from('not a png at all, just text')), null);
  assert.equal(pngSize(png.subarray(0, 12)), null);
});

test('an edited SVG with the old PNG is the failure this guard exists for', () => {
  const result = verify({ svg: editedSvg, png, lock });
  assert.equal(result.ok, false);
  assert.equal(result.problems.length, 1);
  assert.match(result.problems[0], /was edited and docs\/assets\/social-preview\.png was not re-rendered/);
  assert.match(result.problems[0], /node scripts\/assets\.mjs --write/);
});

test('a re-render without a re-record is caught in the other direction', () => {
  const result = verify({ svg, png: pngFixture(CARD.width, CARD.height, 4096), lock });
  assert.equal(result.ok, false);
  assert.match(result.problems[0], /docs\/assets\/social-preview\.png changed but docs\/assets\/social-preview\.svg did not/);
});

test('both files moving together is still a stale lock, not a pass', () => {
  const result = verify({ svg: editedSvg, png: pngFixture(CARD.width, CARD.height, 4096), lock });
  assert.equal(result.ok, false);
  assert.match(result.problems[0], /both changed/);
});

test('the recorded pair, and nothing else, passes', () => {
  assert.deepEqual(verify({ svg, png, lock }), { ok: true, problems: [] });
});

test('a missing lock asks for a render and a record', () => {
  const result = verify({ svg, png, lock: null });
  assert.equal(result.ok, false);
  assert.match(result.problems[0], /no docs\/assets\/social-preview\.lock\.json/);
});

test('a wrong size or an oversized render is refused before it is recorded', () => {
  assert.match(pngProblems(pngFixture(1200, 630))[0], /not 1280×640/);
  assert.match(pngProblems(Buffer.from('jpeg, honestly'))[0], /is not a PNG/);
  const huge = Buffer.concat([pngFixture(CARD.width, CARD.height), Buffer.alloc(CARD.maxBytes)]);
  assert.match(pngProblems(huge)[0], /over GitHub's 1048576-byte social-preview limit/);
  assert.deepEqual(pngProblems(png), []);
});

test('the lock records both hashes, the size and the dimensions, and re-reads unchanged', () => {
  assert.equal(lock.svg.sha256, fingerprint(svg).sha256);
  assert.equal(lock.png.sha256, fingerprint(png).sha256);
  assert.deepEqual([lock.png.width, lock.png.height], [1280, 640]);
  assert.equal(lock.png.bytes, png.length);
  assert.deepEqual(JSON.parse(formatLock(lock)), lock);
  assert.equal(formatLock(buildLock({ svg, png })), formatLock(lock));
});
