#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Exercise the Android/Termux row of `docs/platforms.md` on a desktop runner.
 *
 * Node on Termux reports `process.platform === 'linux'`, so the only signal that makes this
 * repository treat a host as Android is `TERMUX_VERSION` in the environment. This script sets
 * that variable and then runs the real commands the platform table promises, checking the
 * result rather than the code:
 *
 *   doctor                 classifies the host as Android, gates yes, docker no, Agent Zero no
 *   agent-zero             refuses instead of looking for a Docker daemon that is not there
 *   blue, red, lab --stub  the offline gate lists run to exit 0 with the host saying Android
 *   report                 renders the coverage matrix to a temporary file
 *
 * It never runs `check`, because `check` runs this script — the four commands above are the
 * subset that proves the same thing without recursing.
 *
 * This is a simulation, not a phone. What it proves and what it does not is written down in
 * `docs/platforms.md`; do not let this pass stand in for a real Termux run.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const termuxVersion = '0.118.1';
const env = { ...process.env, TERMUX_VERSION: termuxVersion };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-termux-'));

/** @type {string[]} */
const failures = [];

/**
 * Run `node scripts/auto.mjs <args>` with `TERMUX_VERSION` set.
 * @param {string[]} args
 * @returns {{status: number, stdout: string, stderr: string}}
 */
const auto = (args) => {
  const result = spawnSync(process.execPath, ['scripts/auto.mjs', ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 180000
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? ''
  };
};

/**
 * @param {string} what
 * @param {boolean} ok
 * @param {string} note
 */
const check = (what, ok, note) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) {
    failures.push(`${what}: ${note}`);
  }
};

try {
  // 1. `doctor` is the reader of the platform table; it must see Android, not Linux.
  const doctor = auto(['doctor', '--json']);
  if (doctor.status !== 0) {
    check('doctor exits 0 under TERMUX_VERSION', false, `exit ${doctor.status}${doctor.stderr ? ` — ${doctor.stderr.split('\n')[0]}` : ''}`);
  } else {
    let payload;
    try {
      payload = JSON.parse(doctor.stdout);
    } catch {
      payload = null;
    }
    check('doctor prints JSON under TERMUX_VERSION', Boolean(payload), 'the output was not JSON');
    if (payload) {
      check('doctor classifies the host as android', payload.host?.kind === 'android', `kind was ${payload.host?.kind}`);
      check('doctor reports gates: yes', payload.capability?.gates === 'yes', `gates was ${payload.capability?.gates}`);
      check('doctor reports docker: no', payload.capability?.docker === 'no', `docker was ${payload.capability?.docker}`);
      check('doctor reports Agent Zero: no', payload.capability?.agentZero === 'no', `agentZero was ${payload.capability?.agentZero}`);
      check(
        'doctor names the Termux shell',
        payload.capability?.shell === 'sh in Termux',
        `shell was ${payload.capability?.shell}`
      );
    }
  }

  // 2. The capability gate itself, not just its description: no Docker daemon, no attempt.
  const agentZero = auto(['agent-zero']);
  check('agent-zero refuses on Android instead of starting Docker', agentZero.status !== 0, `exit ${agentZero.status}`);
  check(
    'the refusal names the host',
    /Docker is not available on Android \(Termux\)/.test(`${agentZero.stdout}${agentZero.stderr}`),
    'the expected message was not printed'
  );

  // 3. The offline commands the table promises, executed with the host still saying Android.
  for (const [title, args] of /** @type {[string, string[]][]} */ ([
    ['blue', ['blue']],
    ['red', ['red']],
    ['lab --stub', ['lab', '--stub', '--limit', '2', '--out', path.join(tmp, 'lab')]]
  ])) {
    const run = auto([...args, '--quiet']);
    check(`${title} runs to exit 0 under TERMUX_VERSION`, run.status === 0, `exit ${run.status}`);
  }

  const reportPath = path.join(tmp, 'coverage.md');
  const report = spawnSync(process.execPath, ['scripts/auto.mjs', 'report', '--out', reportPath], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 180000
  });
  check('report renders under TERMUX_VERSION', (report.status ?? 1) === 0, `exit ${report.status ?? 1}`);
  check('report wrote a coverage matrix', fs.existsSync(reportPath) && fs.statSync(reportPath).size > 0, 'no file was written');

  if (failures.length) {
    console.error(`\nAndroid classification path failed (${failures.length} check(s)):`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(
    `\nAndroid classification path ok — TERMUX_VERSION=${termuxVersion} classified as Android, ` +
      'Agent Zero refused, and blue, red, lab --stub and report all ran offline.'
  );
  console.log('This is a simulation on a desktop runner; docs/platforms.md lists what it cannot prove.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
