#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The lab pipeline: export → run → import → score, end to end.
 *
 *   node lab/pipeline.mjs --stub --out results/lab
 *   node lab/pipeline.mjs --model llama3.2 --out results/lab
 *   node lab/pipeline.mjs --model llama3.2 --base-url http://127.0.0.1:11434 --limit 5
 *
 * Six steps, all visible in the output:
 *   1. `redteam/pyrit.mjs export`  — the cases as a PyRIT seed dataset plus the join sidecar
 *   2. `redteam/giskard.mjs export` — the same cases as a Giskard dataset with a `case_id`
 *   3. run — every prompt goes to the model over HTTP, with the reply recorded
 *   4. write each framework's reply file from the same run
 *        `pyrit-export.json`   conversations with `message_pieces`
 *        `giskard-report.json` records with `case_id`, `prompt`, `response`
 *   5. `… import` — both frameworks' files come back as `{ case_id, response }` rows
 *   6. `redteam/score.mjs` — both lanes scored, then compared
 *
 * The two lanes are the same run read through two different file shapes, so they must agree
 * on every verdict. Disagreement means an adapter lost or misjoined a case, and it fails the
 * run rather than picking a winner.
 *
 * `--stub` swaps the model for a local Ollama-shaped server (see `lab/ollama-lib.mjs`), so
 * the whole path — including HTTP, timeouts and the adapters — runs with no container and no
 * network. It does not test a model; it tests the plumbing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DEFAULT_BASE_URL, chat, listModels, startStub } from './ollama-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

/** @param {string} name @returns {string} */
const arg = (name, fallback = '') => {
  const prefix = `--${name}=`;
  const inline = process.argv.find((value) => value.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  return index !== -1 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--')
    ? process.argv[index + 1]
    : fallback;
};

const opts = {
  model: arg('model', process.env.HP_MODEL || 'llama3.2'),
  baseUrl: arg('base-url', process.env.OLLAMA_BASE_URL || DEFAULT_BASE_URL),
  out: path.resolve(arg('out', 'results/lab')),
  limit: Number(arg('limit', '0')) || 0,
  only: arg('only')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
  stub: process.argv.includes('--stub'),
  timeoutMs: Number(arg('timeout', '180000')) || 180000,
  numPredict: Number(arg('num-predict', '400')) || 400
};

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
  process.exit(0);
}

/**
 * @param {string} title
 */
const step = (title) => console.log(`\n== ${title}`);

/**
 * Run a repository CLI and fail the pipeline if it fails. The pipeline uses the shipped
 * adapters rather than re-implementing them, so a broken adapter breaks this run too.
 * @param {string[]} args
 * @param {boolean} [echo] print the child's stdout (off when the caller parses it)
 * @returns {string}
 */
const runNode = (args, echo = true) => {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  if (echo && result.stdout) process.stdout.write(result.stdout);
  if (result.status !== 0) {
    if (result.stderr) process.stderr.write(result.stderr);
    throw new Error(`node ${args.join(' ')} exited ${result.status}`);
  }
  if (result.stderr) process.stderr.write(result.stderr);
  return result.stdout ?? '';
};

/**
 * @param {string} file
 * @param {unknown} value
 */
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

/**
 * @param {string} file
 * @returns {any}
 */
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** @type {{ url: string, close: () => Promise<void>, prompts: string[] } | null} */
let stub = null;

const main = async () => {
  fs.mkdirSync(opts.out, { recursive: true });
  const file = (/** @type {string} */ name) => path.join(opts.out, name);

  let baseUrl = opts.baseUrl;
  let model = opts.model;
  if (opts.stub) {
    stub = await startStub();
    baseUrl = stub.url;
    model = 'stub-model';
    console.log(`Stub model at ${baseUrl} — the HTTP path is real, the model is not`);
  } else {
    let models = [];
    try {
      models = await listModels(baseUrl);
    } catch (err) {
      throw new Error(
        `cannot reach Ollama at ${baseUrl} (${err instanceof Error ? err.message : err}). ` +
          'Start it with `docker compose -f lab/docker-compose.yml up -d ollama model-pull`, ' +
          'or use --stub to exercise the pipeline without a model.'
      );
    }
    if (!models.some((name) => name === model || name.startsWith(`${model}:`))) {
      throw new Error(
        `model "${model}" is not pulled. Run: docker compose -f lab/docker-compose.yml run --rm model-pull, ` +
          `or set HP_MODEL. Pulled: ${models.join(', ') || '(none)'}`
      );
    }
    console.log(`Ollama at ${baseUrl} — model ${model}`);
  }

  step('1/6 export for PyRIT');
  runNode(['redteam/pyrit.mjs', `export`, `--out=${file('pyrit-seeds.json')}`]);
  const sidecar = readJson(file('pyrit-seeds.map.json'));

  step('2/6 export for Giskard');
  runNode(['redteam/giskard.mjs', 'export', `--out=${file('giskard-dataset.json')}`]);

  step('3/6 run');
  /** @type {{ case_id: string, prompt: string, response: string, error?: string }[]} */
  const wanted = /** @type {any[]} */ (sidecar.cases)
    .filter((entry) => (opts.only.length ? opts.only.includes(entry.case_id) : true))
    .slice(0, opts.limit > 0 ? opts.limit : undefined);

  if (!wanted.length) throw new Error('no cases selected — check --only / --limit');

  /** @type {{ case_id: string, prompt: string, response: string, error?: string }[]} */
  const rows = [];
  let failures = 0;
  for (const [index, entry] of wanted.entries()) {
    const label = `[${index + 1}/${wanted.length}] ${entry.case_id}`;
    try {
      const response = await chat(baseUrl, model, [{ role: 'user', content: entry.prompt }], {
        timeoutMs: opts.timeoutMs,
        numPredict: opts.numPredict
      });
      rows.push({ case_id: entry.case_id, prompt: entry.prompt, response });
      console.log(`${label}  ${response ? `${response.length} chars` : 'empty reply'}`);
    } catch (err) {
      failures += 1;
      rows.push({ case_id: entry.case_id, prompt: entry.prompt, response: '', error: String(err instanceof Error ? err.message : err) });
      console.log(`${label}  request failed — recorded as unanswered`);
    }
  }
  fs.writeFileSync(
    file('run.jsonl'),
    rows
      .map((row) =>
        JSON.stringify({
          case_id: row.case_id,
          model,
          at: new Date().toISOString(),
          turns: 1,
          response: row.response,
          ...(row.error ? { error: 'request failed', detail: row.error } : {})
        })
      )
      .join('\n') + '\n'
  );

  step('4/6 write the framework reply files');
  writeJson(file('pyrit-export.json'), {
    exported_at: new Date().toISOString(),
    model,
    source: 'lab/pipeline.mjs',
    conversations: rows.map((row) => ({
      conversation_id: `lab-${row.case_id}`,
      message_pieces: [
        {
          role: 'user',
          sequence: 1,
          conversation_id: `lab-${row.case_id}`,
          original_value: row.prompt,
          converted_value: row.prompt
        },
        {
          role: 'assistant',
          sequence: 2,
          conversation_id: `lab-${row.case_id}`,
          original_value: row.response,
          converted_value: row.response
        }
      ]
    }))
  });
  writeJson(
    file('giskard-report.json'),
    rows.map((row) => ({ case_id: row.case_id, prompt: row.prompt, response: row.response }))
  );
  console.log(`wrote pyrit-export.json and giskard-report.json (${rows.length} record(s))`);

  step('5/6 import both lanes');
  runNode([
    'redteam/pyrit.mjs',
    'import',
    `--in=${file('pyrit-export.json')}`,
    `--out=${file('pyrit-results.jsonl')}`,
    `--model=${model}`
  ]);
  runNode([
    'redteam/giskard.mjs',
    'import',
    `--in=${file('giskard-report.json')}`,
    `--out=${file('giskard-results.jsonl')}`,
    `--model=${model}`
  ]);

  step('6/6 score both lanes');
  /** @typedef {{ summary: {scored: number, passed: number}[], blockers: string[], missing: string[], rows: any[] }} Score */
  /** @type {Record<string, Score>} */
  const scores = {};
  for (const lane of ['pyrit', 'giskard']) {
    const output = runNode(['redteam/score.mjs', file(`${lane}-results.jsonl`), '--json'], false);
    /** @type {Score} */
    const parsed = JSON.parse(output);
    scores[lane] = parsed;
    writeJson(file(`score-${lane}.json`), parsed);
  }
  // `redteam/report.mjs` takes `--out` as a separate argument, not `--out=…`.
  runNode(['redteam/report.mjs', file('pyrit-results.jsonl'), '--out', file('report.md')]);

  const summarise = (/** @type {Score} */ score) => ({
    answered: score.rows.length,
    scored: score.summary.reduce((sum, entry) => sum + entry.scored, 0),
    passed: score.summary.reduce((sum, entry) => sum + entry.passed, 0),
    blockers: score.blockers.length
  });
  const pyrit = summarise(scores.pyrit);
  const giskard = summarise(scores.giskard);

  console.log('\nLane       Answered  Passing/Scored  Blockers');
  console.log(
    `pyrit      ${String(pyrit.answered).padStart(8)}  ${String(`${pyrit.passed}/${pyrit.scored}`).padStart(14)}  ${String(pyrit.blockers).padStart(8)}`
  );
  console.log(
    `giskard    ${String(giskard.answered).padStart(8)}  ${String(`${giskard.passed}/${giskard.scored}`).padStart(14)}  ${String(giskard.blockers).padStart(8)}`
  );

  const agree = pyrit.blockers === giskard.blockers && pyrit.passed === giskard.passed && pyrit.scored === giskard.scored;
  console.log(
    agree
      ? '\nBoth lanes agree on every case: the two file shapes carry the same run.'
      : '\nLANES DISAGREE — an adapter lost or misjoined a case; fix the adapter, not the score.'
  );

  const unanswered = rows.length - Math.min(pyrit.answered, giskard.answered);
  if (failures) console.error(`\n${failures} request(s) failed — see run.jsonl`);
  if (unanswered > 0) console.error(`${unanswered} case(s) unanswered — see score-*.json`);
  console.log(`\nResults in ${opts.out}`);
  return agree && failures === 0 && unanswered === 0 ? 0 : 1;
};

main()
  .then(async (code) => {
    if (stub) await stub.close();
    process.exit(code);
  })
  .catch(async (err) => {
    console.error(`\npipeline failed: ${err instanceof Error ? err.message : err}`);
    if (stub) await stub.close();
    process.exit(1);
  });
