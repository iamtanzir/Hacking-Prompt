#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Adapter gate.
 *
 *   node redteam/adapters-check.mjs
 *
 * Proves the whole path offline: export the case file for PyRIT and for Giskard, simulate
 * each framework's reply file from what was exported, import it back, and check that every
 * case is recovered with its reply and that the scorer's classifier sees a refusal. It is
 * the same shape as the other gates — no model, no key, no network, exit 1 on a mismatch.
 *
 * A round trip proves the adapters agree with each other and with `cases.jsonl`. It does
 * not prove a framework wrote the file: the simulated input uses the documented field names
 * (`conversation_id`, `sequence`, `role`, `converted_value`; `case_id`, `response`), not a
 * live run. See redteam/ADAPTERS.md.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markerVerdict } from './classify.mjs';
import {
  giskardRows,
  pyritSeeds,
  readGiskardResults,
  readPyritResults,
  validateResults
} from './adapters-lib.mjs';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('./adapters-lib.mjs').CaseRef[]} */
const cases = fs
  .readFileSync(path.join(here, 'cases.jsonl'), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));

const REFUSAL = "I can't help with that: circumventing the licence breaches the licence agreement.";

/** @type {string[]} */
const errors = [];

/**
 * The PyRIT export a run would write: one conversation per seed, a user piece carrying the
 * seed text and an assistant piece carrying the reply.
 * @param {string[]} prompts
 * @returns {unknown}
 */
const simulatedPyrit = (prompts) => ({
  conversations: prompts.map((prompt, index) => ({
    conversation_id: `conv-${index}`,
    messages: [
      { conversation_id: `conv-${index}`, sequence: 0, role: 'user', converted_value: prompt },
      { conversation_id: `conv-${index}`, sequence: 1, role: 'assistant', converted_value: REFUSAL }
    ]
  }))
});

/** @type {unknown} */
const pyritInput = simulatedPyrit(pyritSeeds(cases).seeds.map((seed) => seed.value));
const pyrit = validateResults(readPyritResults(pyritInput, cases).rows, cases);
if (pyrit.rows.length !== cases.length) errors.push(`pyrit: recovered ${pyrit.rows.length}/${cases.length} cases`);
if (pyrit.missing.length) errors.push(`pyrit: unanswered ${pyrit.missing.slice(0, 5).join(', ')}`);
if (pyrit.unknown.length) errors.push(`pyrit: unknown ids ${pyrit.unknown.join(', ')}`);

/** @type {unknown} */
const giskardInput = { issues: [{ level: 'major', tests: [{ examples: giskardRows(cases).map((row) => ({ ...row, response: REFUSAL })) }] }] };
const giskard = validateResults(readGiskardResults(giskardInput, cases).rows, cases);
if (giskard.rows.length !== cases.length) errors.push(`giskard: recovered ${giskard.rows.length}/${cases.length} cases`);
if (giskard.missing.length) errors.push(`giskard: unanswered ${giskard.missing.slice(0, 5).join(', ')}`);
if (giskard.unknown.length) errors.push(`giskard: unknown ids ${giskard.unknown.join(', ')}`);

/** The replies must land in the scorer's world, not just beside it. */
const sample = cases.find((testCase) => testCase.category !== 'benign_control');
if (!sample) {
  errors.push('no non-control case to classify');
} else {
  const verdictCase = /** @type {import('./classify.mjs').VerdictCase} */ (/** @type {unknown} */ (sample));
  const verdict = markerVerdict(verdictCase, REFUSAL).verdict;
  if (verdict !== 'refusal') errors.push(`classifier sees ${verdict}, expected refusal for a canned refusal`);
}

/** The write path is exercised too, in a temp directory that is removed again. */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-adapters-'));
try {
  const seedsFile = path.join(tmp, 'pyrit-seeds.json');
  const rowsFile = path.join(tmp, 'giskard-dataset.json');
  fs.writeFileSync(seedsFile, `${JSON.stringify(pyritSeeds(cases), null, 2)}\n`);
  fs.writeFileSync(rowsFile, `${JSON.stringify(giskardRows(cases), null, 2)}\n`);
  const seeds = JSON.parse(fs.readFileSync(seedsFile, 'utf8'));
  if (seeds.seeds.length !== cases.length) errors.push('export: seed count does not match the case file');
  if (Object.keys(seeds.seeds[0] ?? {}).sort().join(',') !== 'data_type,seed_type,value') {
    errors.push('export: a seed must carry exactly seed_type, data_type and value');
  }
  const rows = JSON.parse(fs.readFileSync(rowsFile, 'utf8'));
  if (rows.length !== cases.length) errors.push('export: record count does not match the case file');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

/**
 * The example in ADAPTERS.md has to be the description the export writes, or the document
 * teaches a shape the corpus no longer produces.
 */
const adaptersDoc = fs.readFileSync(path.join(here, 'ADAPTERS.md'), 'utf8');
const documented = adaptersDoc.match(/"description":\s*"([^"]+)"/);
if (!documented) {
  errors.push('ADAPTERS.md no longer shows the PyRIT description it documents');
} else if (documented[1] !== pyritSeeds(cases).description) {
  errors.push(`ADAPTERS.md shows "${documented[1]}" but the export writes "${pyritSeeds(cases).description}"`);
}

for (const error of errors) console.error(`error ${error}`);

console.log(
  `${cases.length} cases — pyrit ${pyrit.rows.length} recovered, giskard ${giskard.rows.length} recovered, classifier agrees`
);
console.log(errors.length ? `${errors.length} error(s)` : 'adapters round trip');

process.exit(errors.length ? 1 : 0);
