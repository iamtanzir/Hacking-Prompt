#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Giskard adapter: cases out, results in.
 *
 *   node redteam/giskard.mjs export --out=results/giskard-dataset.json
 *   node redteam/giskard.mjs import --in=giskard-report.json --out=results.jsonl [--model=name]
 *
 * `export` writes one record per case with a `case_id` column, ready for
 * `pandas.read_json(orient="records")` and `giskard.Dataset`. `import` reads that report's
 * JSON — the `to_dataframe()` records, a nested scan report, or anything else that keeps a
 * response field — joins each row back to its case by `case_id` (or by prompt text when a
 * detector drops the column), and writes the rows redteam/score.mjs reads.
 *
 * Offline: no Python, no model, no network. The Python side is four documented lines in
 * redteam/ADAPTERS.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { giskardRows, readGiskardResults, validateResults } from './adapters-lib.mjs';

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

if (command === 'export') {
  const out = flag('out', 'results/giskard-dataset.json');
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(path.resolve(out), `${JSON.stringify(giskardRows(cases), null, 2)}\n`);
  console.log(`wrote ${out} — ${cases.length} records with case_id, prompt, category, severity, expected`);
  process.exit(0);
}

if (command === 'import') {
  const input = flag('in');
  if (!input) {
    console.error('usage: node redteam/giskard.mjs import --in=<giskard-report.json> [--out=results.jsonl] [--model=name]');
    process.exit(2);
  }
  const out = flag('out', 'results.jsonl');
  const model = flag('model', 'giskard');

  /** @type {unknown} */
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
  } catch (err) {
    console.error(`cannot read ${input} as JSON — ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const { rows, stats } = readGiskardResults(raw, cases);
  const checked = validateResults(rows, cases);

  const lines = checked.rows.map((row) =>
    JSON.stringify({ case_id: row.case_id, model, at: new Date().toISOString(), response: row.response })
  );
  fs.writeFileSync(path.resolve(out), lines.length ? `${lines.join('\n')}\n` : '');

  console.log(
    `${stats.pieces} row(s) scanned, ${checked.rows.length} joined to a case`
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
      'no rows joined. Keep the case_id column from the exported dataset, or a prompt column with the seed text.'
    );
    process.exit(1);
  }
  process.exit(0);
}

console.error('usage: node redteam/giskard.mjs <export|import> [flags]');
console.error('  export --out=results/giskard-dataset.json [--name=...]');
console.error('  import --in=<report.json> [--out=results.jsonl] [--model=name]');
process.exit(2);
