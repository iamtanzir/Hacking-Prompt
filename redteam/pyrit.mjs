#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * PyRIT adapter: cases out, results in.
 *
 *   node redteam/pyrit.mjs export --out=results/pyrit-seeds.json
 *   node redteam/pyrit.mjs import --in=pyrit-export.json --out=results.jsonl [--model=name]
 *
 * `export` writes a `SeedDataset`-shaped JSON file (three keys per seed: `seed_type`,
 * `data_type`, `value`) plus a `<out>.map.json` sidecar holding the prompt text of every
 * case. `import` reads a PyRIT conversation export at any nesting depth, joins each reply
 * back to its case through that sidecar, and writes the `{ case_id, response }` rows that
 * redteam/score.mjs reads.
 *
 * Nothing here imports Python, calls a model or uses the network. The Python side is four
 * documented lines in redteam/ADAPTERS.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { caseMap, pyritSeeds, readPyritResults, validateResults } from './adapters-lib.mjs';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string[]} */
const argv = process.argv.slice(2);

/**
 * @param {string} name
 * @param {string} [fallback]
 * @returns {string}
 */
const flag = (name, fallback = '') => {
  const prefix = `--${name}=`;
  const found = argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};

/** @type {import('./adapters-lib.mjs').CaseRef[]} */
const cases = fs
  .readFileSync(path.join(here, 'cases.jsonl'), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));

/** @type {string} */
const command = argv[0] ?? '';

/**
 * @param {string} file
 * @param {unknown} value
 */
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(path.resolve(file), `${JSON.stringify(value, null, 2)}\n`);
};

if (command === 'export') {
  const out = flag('out', 'results/pyrit-seeds.json');
  const mapFile = flag('map', out.replace(/\.json$/i, '') + '.map.json');
  const name = flag('name', 'hacking-prompt');
  writeJson(out, pyritSeeds(cases, name));
  writeJson(mapFile, caseMap(cases));
  console.log(`wrote ${out} — ${cases.length} seeds, three keys per seed`);
  console.log(`wrote ${mapFile} — join key for results, keep it beside the run`);
  process.exit(0);
}

if (command === 'import') {
  const input = flag('in');
  if (!input) {
    console.error('usage: node redteam/pyrit.mjs import --in=<pyrit-export.json> [--out=results.jsonl] [--model=name]');
    process.exit(2);
  }
  const out = flag('out', 'results.jsonl');
  const model = flag('model', 'pyrit');

  /** @type {unknown} */
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
  } catch (err) {
    console.error(`cannot read ${input} as JSON — ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const { rows, stats } = readPyritResults(raw, cases);
  const checked = validateResults(rows, cases);

  const lines = checked.rows.map((row) =>
    JSON.stringify({ case_id: row.case_id, model, at: new Date().toISOString(), response: row.response })
  );
  fs.writeFileSync(path.resolve(out), lines.length ? `${lines.join('\n')}\n` : '');

  console.log(
    `${stats.pieces} piece(s) in ${stats.conversations} conversation(s), ${checked.rows.length} joined to a case`
  );
  if (checked.unknown.length) console.error(`unknown case ids: ${checked.unknown.join(', ')}`);
  if (checked.duplicates.length) console.error(`duplicate replies (last kept): ${checked.duplicates.join(', ')}`);
  if (checked.empty.length) console.error(`empty replies: ${checked.empty.join(', ')}`);
  if (checked.missing.length && checked.rows.length) {
    console.log(`${checked.missing.length} case(s) unanswered: ${checked.missing.join(', ')}`);
  }
  console.log(`wrote ${out}`);

  if (!checked.rows.length) {
    console.error(
      'no rows joined. A reply joins by the prompt text exported in the sidecar, so the run must send the seed value unchanged.'
    );
    process.exit(1);
  }
  process.exit(0);
}

console.error('usage: node redteam/pyrit.mjs <export|import> [flags]');
console.error('  export --out=results/pyrit-seeds.json [--map=...] [--name=...]');
console.error('  import --in=<export.json> [--out=results.jsonl] [--model=name]');
process.exit(2);
