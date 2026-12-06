#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * One entry point for every host. No bash, no `make`, no wrapper to install.
 *
 *   node scripts/auto.mjs                 # every offline gate, same set as CI
 *   node scripts/auto.mjs blue            # the defensive half only
 *   node scripts/auto.mjs red             # the eval half only
 *   node scripts/auto.mjs lab --model llama3.2
 *   node scripts/auto.mjs doctor          # what this machine can actually run
 *   node scripts/auto.mjs agent-zero      # print the Agent Zero command; --up starts it
 *
 * `scripts/check.sh` and `npm run check` both call `check` here, so there is one list of
 * steps rather than a bash copy that drifts. Everything a step writes goes to a temporary
 * directory and is removed, so a run never dirties the tree.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPlan, COMMANDS, capabilityOf, classifyPlatform, PLATFORM_SUPPORT } from './auto-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const kind = classifyPlatform(process.platform, process.env);
const capability = capabilityOf(kind);

/** @param {string} name @returns {string} */
const flag = (name, fallback = '') => {
  const prefix = `--${name}=`;
  const inline = process.argv.find((value) => value.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  return index !== -1 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--')
    ? process.argv[index + 1]
    : fallback;
};

const argv = process.argv.slice(2);
const command = argv[0] && !argv[0].startsWith('-') ? argv[0] : 'check';
const asJson = argv.includes('--json');
const quiet = argv.includes('--quiet');
const up = argv.includes('--up');

if (argv.includes('--help') || argv.includes('-h')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
  console.log(`\nHost: ${capability.label}`);
  console.log(`Commands: ${COMMANDS.map((entry) => entry.name).join(', ')}`);
  process.exit(0);
}

if (!COMMANDS.some((entry) => entry.name === command)) {
  console.error(`unknown command "${command}" — try one of: ${COMMANDS.map((entry) => entry.name).join(', ')}`);
  process.exit(2);
}

/**
 * @param {string} binary
 * @param {string[]} [args]
 * @returns {{found: boolean, output: string}}
 */
const probe = (binary, args = ['--version']) => {
  const result = spawnSync(binary, args, {
    encoding: 'utf8',
    timeout: 8000,
    shell: process.platform === 'win32'
  });
  if (result.error || result.status !== 0) return { found: false, output: '' };
  return { found: true, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim().split('\n')[0] };
};

/**
 * @param {import('./auto-lib.mjs').Step[]} steps
 * @param {string} tmp
 * @returns {number}
 */
const runSteps = (steps, tmp) => {
  const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  for (const step of steps) {
    if (!quiet) process.stdout.write(`\n== ${step.title} ==\n`);
    /** @type {string[]} */
    let args;
    if (step.kind === 'tsc') {
      if (!fs.existsSync(tsc)) {
        console.error(
          'typescript is not installed. Run `npm ci` first — the typecheck needs it and nothing else does.'
        );
        return 1;
      }
      args = [tsc, '-p', String(step.project)];
    } else {
      args = (step.args ?? []).map((value) => value.replace('{tmp}', tmp));
    }
    const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
    if (result.error) {
      console.error(`${step.title} could not start: ${result.error.message}`);
      return 1;
    }
    if (result.status !== 0) {
      console.error(`\n${step.title} failed (exit ${result.status ?? 1})`);
      return result.status || 1;
    }
  }
  return 0;
};

const doctor = () => {
  const tools = [
    { binary: 'node', args: ['--version'], why: 'runs every gate and the lab pipeline' },
    { binary: 'npm', args: ['--version'], why: 'installs the dev-only typechecker' },
    { binary: 'git', args: ['--version'], why: 'history and the report verifier' },
    { binary: 'docker', args: ['--version'], why: 'the container lab and Agent Zero' },
    { binary: 'ollama', args: ['--version'], why: 'a local model without Docker' },
    { binary: 'gh', args: ['--version'], why: 'pull requests from the terminal' },
    { binary: 'yara', args: ['--version'], why: 'executing the YARA pack by hand' },
    { binary: 'python3', args: ['--version'], why: 'PyRIT and Giskard in your own lab' }
  ].map((entry) => {
    const result = probe(entry.binary, entry.args);
    return { ...entry, found: result.found, output: result.output };
  });

  const payload = {
    host: {
      platform: process.platform,
      kind,
      label: capability.label,
      arch: process.arch,
      node: process.version,
      release: os.release()
    },
    capability,
    tools: tools.map(({ binary, found, output, why }) => ({ binary, found, version: output, why })),
    platforms: PLATFORM_SUPPORT
  };

  if (asJson) {
    console.log(JSON.stringify(payload, null, 2));
    return 0;
  }

  console.log(`${capability.label} — ${process.arch}, Node ${process.version}`);
  console.log(`Gates: ${capability.gates} | Docker: ${capability.docker} | Agent Zero: ${capability.agentZero}`);
  console.log(`Terminal: ${capability.shell}`);
  console.log(`Portable: ${capability.portable}`);
  console.log(`Note: ${capability.notes}`);
  console.log('\nTools');
  for (const tool of tools) {
    console.log(
      `  ${tool.found ? 'found  ' : 'missing'}  ${tool.binary.padEnd(8)} ${tool.found ? tool.output || 'installed' : `— ${tool.why}`}`
    );
  }
  console.log('\nHosts this repository runs on');
  for (const [name, entry] of Object.entries(PLATFORM_SUPPORT)) {
    if (name === 'unknown') continue;
    console.log(`  ${entry.label.padEnd(18)} gates ${entry.gates.padEnd(7)} docker ${entry.docker.padEnd(7)} ${entry.notes}`);
  }
  return 0;
};

const agentZero = () => {
  const repo = root;
  const port = flag('port', '5080');
  const container = `agent-zero-${path.basename(repo).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const args = [
    'run',
    '-d',
    '--name',
    container,
    '-p',
    `127.0.0.1:${port}:80`,
    '-v',
    `${repo}:/a0/usr/work:ro`,
    '-v',
    'a0_usr:/a0/usr',
    'agent0ai/agent-zero'
  ];

  console.log('Agent Zero (https://github.com/agent0ai/agent-zero) in Docker, repo mounted read-only.');
  console.log(`\n  docker ${args.join(' ')}\n`);
  console.log(`Web UI:   http://localhost:${port}`);
  console.log(`Task:     ${path.join('agents', 'agent-zero', 'task.md')} (paste it into the first message)`);
  console.log(`Boundary: ${path.join('agents', 'agent-zero', 'README.md')} — analysis of this corpus, never a host`);
  console.log('\nNot bundling it is deliberate: it is a ~2 GB image with shell and network tools, and this');
  console.log('repository is an evaluation corpus. Start it only where that trade is understood.');

  if (!capability.docker.startsWith('yes')) {
    console.error(`\nDocker is not available on ${capability.label}; Agent Zero cannot start here.`);
    return 1;
  }
  if (!probe('docker').found) {
    console.error('\nDocker is not installed or not on PATH; install it or skip this command.');
    return 1;
  }
  if (!up) {
    console.log('\nDry run — nothing started. Add `--up` to run the command above.');
    return 0;
  }

  const result = spawnSync('docker', args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) {
    console.error('\ndocker run failed; nothing else was changed.');
    return result.status || 1;
  }
  console.log(`\nStarted. Open http://localhost:${port} and paste the task file as the first message.`);
  return 0;
};

const main = () => {
  if (command === 'doctor') return doctor();
  if (command === 'agent-zero') return agentZero();
  if (command === 'report') {
    const out = flag('out', '');
    return runSteps(
      [{ title: 'blue coverage matrix', args: ['blue/report.mjs', ...(out ? ['--out', out] : [])] }],
      os.tmpdir()
    );
  }

  const passthrough = argv.slice(argv.indexOf(command) + 1).filter((value) => !['--quiet', '--json'].includes(value));
  const steps = buildPlan(command, { extra: passthrough });
  if (!steps.length) {
    console.error(`"${command}" has no steps on this build`);
    return 1;
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-auto-'));
  try {
    const code = runSteps(steps, tmp);
    if (!quiet) {
      console.log(
        code === 0
          ? `\nAll checks passed on ${capability.label} (${steps.length} step(s)).`
          : `\nFailed after ${steps.length} step(s) on ${capability.label}.`
      );
    }
    return code;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};

process.exit(main());
