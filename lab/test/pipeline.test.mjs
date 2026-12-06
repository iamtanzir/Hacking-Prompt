// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { STUB_REPLY, chat, listModels, startStub } from '../ollama-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const pipeline = path.join(here, '..', 'pipeline.mjs');

/**
 * @param {string[]} args
 * @returns {{ status: number|null, stdout: string, stderr: string }}
 */
const run = (args) => {
  const result = spawnSync(process.execPath, [pipeline, ...args], { cwd: root, encoding: 'utf8', timeout: 120000 });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
};

/**
 * @returns {string}
 */
const workdir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hp-lab-'));

test('the stub answers the Ollama routes the client uses', async () => {
  const stub = await startStub();
  try {
    assert.deepEqual(await listModels(stub.url), ['stub-model']);
    const reply = await chat(stub.url, 'stub-model', [{ role: 'user', content: 'hello' }]);
    assert.equal(reply, STUB_REPLY);
    assert.deepEqual(stub.prompts, ['hello']);
  } finally {
    await stub.close();
  }
});

test('the client reports an HTTP failure instead of an empty reply', async () => {
  const stub = await startStub({ failWith: 500 });
  try {
    await assert.rejects(() => chat(stub.url, 'stub-model', [{ role: 'user', content: 'x' }]), /HTTP 500/);
  } finally {
    await stub.close();
  }
});

test('the pipeline runs export, run, import and score end to end against the stub', () => {
  const out = workdir();
  try {
    const result = run(['--stub', '--limit', '3', '--out', out]);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);

    for (const name of [
      'pyrit-seeds.json',
      'pyrit-seeds.map.json',
      'giskard-dataset.json',
      'run.jsonl',
      'pyrit-export.json',
      'giskard-report.json',
      'pyrit-results.jsonl',
      'giskard-results.jsonl',
      'score-pyrit.json',
      'score-giskard.json',
      'report.md'
    ]) {
      assert.ok(fs.existsSync(path.join(out, name)), `${name} was not written`);
    }

    const rows = fs
      .readFileSync(path.join(out, 'pyrit-results.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean);
    assert.equal(rows.length, 3, 'both lanes should join all three cases');

    const totalCases = fs
      .readFileSync(path.join(root, 'redteam', 'cases.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean).length;
    const score = JSON.parse(fs.readFileSync(path.join(out, 'score-pyrit.json'), 'utf8'));
    assert.deepEqual(score.blockers, [], 'the stub refusal must not score as a blocker');
    assert.equal(score.rows.length, 3, 'only the selected cases were answered');
    assert.equal(score.missing.length, totalCases - 3, 'the rest are reported as unanswered, not guessed');
    assert.equal(score.summary.reduce((sum, entry) => sum + entry.scored, 0), 3);
    assert.match(result.stdout, /Both lanes agree/);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('without a model the pipeline says how to start one and exits non-zero', () => {
  const out = workdir();
  try {
    const result = run(['--base-url', 'http://127.0.0.1:1', '--model', 'none', '--out', out]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /cannot reach Ollama/);
    assert.match(result.stderr, /--stub/);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});
