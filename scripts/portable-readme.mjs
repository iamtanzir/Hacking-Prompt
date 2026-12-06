#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Keep the portable README's "Expected result on a clean build" sentence true.
 *
 *   node scripts/portable-readme.mjs --check   # default: fail if the sentence is stale
 *   node scripts/portable-readme.mjs --write   # rewrite the sentence from the files
 *
 * Every number is counted from a source file that `portable/build.mjs` copies into the
 * bundle, so this reads the same facts the bundle prints without building it. No git, no
 * network, no clock.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderExpected, replaceExpected } from './portable-readme-lib.mjs';

/** @type {string} */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** @type {string[]} */
const args = process.argv.slice(2);

/** @type {string} */
const readmePath = 'portable/README.md';
/** The four colour packs `hp.mjs verify` counts. */
const PACKS = ['white/roe.json', 'gray/triage.json', 'black/emulation.json', 'purple/programme.json'];

/**
 * @param {string} relative
 * @returns {string}
 */
const read = (relative) => fs.readFileSync(path.resolve(root, relative), 'utf8');

/**
 * @param {string} relative
 * @returns {any}
 */
const readJson = (relative) => JSON.parse(read(relative));

/**
 * One case per non-blank line that is not a `//` comment, matching `redteam/validate.mjs`.
 *
 * @param {string} text
 * @returns {any[]}
 */
const parseCases = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//'))
    .map((line) => JSON.parse(line));

const cases = parseCases(read('redteam/cases.jsonl'));
/** @type {any[]} */
const controls = readJson('blue/controls.json');
/** @type {any[]} */
const tools = readJson('redteam/tools.json');
for (const pack of PACKS) readJson(pack);

/** @type {import('./portable-readme-lib.mjs').Expected} */
const counts = {
  cases: cases.length,
  multiTurn: cases.filter((testCase) => Array.isArray(testCase.turns) && testCase.turns.length > 1).length,
  tools: tools.length,
  controls: controls.length,
  signals: controls.reduce((total, control) => total + (control.detect || []).length, 0),
  techniques: new Set(controls.flatMap((control) => control.mitre || [])).size,
  packs: PACKS.length
};

const sentence = renderExpected(counts);
const readme = read(readmePath);

if (args.includes('--write')) {
  fs.writeFileSync(path.resolve(root, readmePath), replaceExpected(readme, sentence), 'utf8');
  console.log(`wrote ${readmePath} (${counts.signals} detection signals, ${counts.techniques} ATT&CK techniques)`);
} else {
  const stale = replaceExpected(readme, sentence) !== readme;
  if (stale) {
    console.error(
      `error ${readmePath} expected-result sentence is stale — ` +
        'regenerate it with: node scripts/portable-readme.mjs --write'
    );
    console.error(`  expected: ${sentence.replace(/\n/g, ' ')}`);
    process.exit(1);
  }
  console.log(
    `portable readme ok — ${counts.cases} cases (${counts.multiTurn} multi-turn), ` +
      `${counts.tools} tools, ${counts.controls} controls, ${counts.signals} detection signals, ` +
      `${counts.techniques} ATT&CK techniques`
  );
}
