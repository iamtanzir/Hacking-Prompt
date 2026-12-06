#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Keep the committed social-preview PNG honest about its SVG.
 *
 *   node scripts/assets.mjs            # check the pair (a step of `node scripts/auto.mjs check`)
 *   node scripts/assets.mjs --write    # re-record the lock after a render
 *   node scripts/assets.mjs --print    # show the lock `--write` would record
 *
 * GitHub's Settings → Social preview takes the PNG, not the SVG, so the two can drift
 * silently: the source gets a new colour, the render does not. Rendering needs a rasteriser
 * and stays a manual step — README says how — while this script records and checks the
 * sha256 pair in `docs/assets/social-preview.lock.json`. Editing the SVG alone fails the
 * gates with the command to fix it. The rule itself lives in `assets-lib.mjs`; this file is
 * only the reader, the same split every other gate in this repository uses.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLock, CARD, formatLock, pngProblems, verify } from './assets-lib.mjs';

/** @type {string} */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** @type {string[]} */
const args = process.argv.slice(2);
/** @type {boolean} */
const write = args.includes('--write');
/** @type {boolean} */
const print = args.includes('--print');

/**
 * @param {string} relative
 * @returns {Buffer}
 */
const read = (relative) => fs.readFileSync(path.resolve(root, relative));

const svg = read(CARD.svg);
const png = read(CARD.png);

/** @type {import('./assets-lib.mjs').Lock | null} */
let lock = null;
try {
  lock = JSON.parse(fs.readFileSync(path.resolve(root, CARD.lock), 'utf8'));
} catch {
  lock = null;
}

if (write || print) {
  const problems = pngProblems(png);
  if (problems.length && !print) {
    for (const problem of problems) console.error(`error ${problem}`);
    process.exit(1);
  }
  const next = formatLock(buildLock({ svg, png }));
  if (print) {
    process.stdout.write(next);
  } else {
    fs.writeFileSync(path.resolve(root, CARD.lock), next, 'utf8');
    const recorded = JSON.parse(next);
    console.log(
      `wrote ${CARD.lock} (svg ${recorded.svg.sha256.slice(0, 12)}, png ${recorded.png.sha256.slice(0, 12)}, ${recorded.png.width}×${recorded.png.height})`
    );
  }
} else {
  const result = verify({ svg, png, lock });
  if (!result.ok) {
    for (const problem of result.problems) console.error(`error ${problem}`);
    process.exit(1);
  }
  const pngInfo = /** @type {import('./assets-lib.mjs').PngFingerprint} */ (lock?.png);
  console.log(
    `social preview: ${CARD.png} matches ${CARD.svg} (${pngInfo.width}×${pngInfo.height}, ${Math.round((pngInfo.bytes / 1024) * 10) / 10} KB, sha256 ${pngInfo.sha256.slice(0, 12)})`
  );
}
