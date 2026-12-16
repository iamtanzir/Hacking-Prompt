// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Platform support and step plans for `scripts/auto.mjs`.
 *
 * The repository had one way to run everything: `scripts/check.sh`. That is bash, so on a
 * clean Windows box without Git Bash the gates could not run at all, and on Android (Termux)
 * only some of them. This module is the portable answer — Node is already the only runtime
 * the corpus needs, and it is the one thing all the supported hosts have in common (except
 * webOS, which is honest about it below).
 *
 * Pure on purpose: no filesystem, no child processes, so the platform table and the plans can
 * be unit tested with fixtures instead of by being run on five operating systems.
 *
 * @typedef {'linux'|'macos'|'windows'|'android'|'webos'|'unknown'} PlatformKind
 *
 * @typedef {Object} Capability
 * @property {string} label human name
 * @property {'yes'|'no'|'partial'} gates `auto.mjs check` and friends
 * @property {string} shell what a terminal-based workflow uses
 * @property {'yes'|'no'|'partial'} docker container lab
 * @property {'yes'|'no'|'partial'} agentZero Agent Zero needs Docker
 * @property {string} portable what the portable bundle can do
 * @property {string} notes the one thing to know
 *
 * @typedef {Object} Step
 * @property {string} title
 * @property {string[]} [args] argv after the node executable
 * @property {'tsc'} [kind] a step that needs the local TypeScript install
 * @property {string} [project] tsconfig for a `tsc` step
 */

/** `yes` = everything works, `partial` = the offline parts work, `no` = nothing does. */
export const PLATFORM_SUPPORT = /** @type {Record<PlatformKind, Capability>} */ ({
  linux: {
    label: 'Linux',
    gates: 'yes',
    shell: 'bash or sh',
    docker: 'yes',
    agentZero: 'yes',
    portable: 'yes — `node portable/hp.mjs`',
    notes: 'The reference platform: every gate, the stub lab, Docker and Agent Zero work here.'
  },
  macos: {
    label: 'macOS',
    gates: 'yes',
    shell: 'zsh or bash',
    docker: 'yes',
    agentZero: 'yes',
    portable: 'yes — `node portable/hp.mjs`',
    notes: 'Same as Linux; Docker Desktop provides the container runtime.'
  },
  windows: {
    label: 'Windows',
    gates: 'yes',
    shell: 'PowerShell, cmd (`scripts\\auto.cmd`) or Git Bash',
    docker: 'yes',
    agentZero: 'yes',
    portable: 'yes — `node portable\\hp.mjs` or `run.cmd`',
    notes: 'No bash needed: `node scripts/auto.mjs` is the entry point, `scripts\\auto.cmd` is the double-click wrapper.'
  },
  android: {
    label: 'Android (Termux)',
    gates: 'yes',
    shell: 'sh in Termux',
    docker: 'no',
    agentZero: 'no',
    portable: 'yes — `node portable/hp.mjs`',
    notes: 'Install Termux + `pkg install nodejs`. The gates and the stub lab run; a container lab and Agent Zero do not, because Termux has no Docker daemon.'
  },
  webos: {
    label: 'webOS',
    gates: 'no',
    shell: 'none',
    docker: 'no',
    agentZero: 'no',
    portable: 'partial — open `portable/dist/hacking-prompt-portable/index.html` in the browser',
    notes: 'webOS has no Node runtime, so no gate can run on the device. The static bundle opens in its browser, read-only.'
  },
  unknown: {
    label: 'Unknown',
    gates: 'partial',
    shell: 'unknown',
    docker: 'partial',
    agentZero: 'partial',
    portable: 'yes — if Node is available',
    notes: 'Node is present but the platform is not recognised; only Node-based steps are attempted.'
  }
});

/**
 * Map Node's `process.platform` (plus the environment, because Termux reports `linux`) to a
 * supported host.
 * @param {string} platform value of `process.platform`
 * @param {Record<string, string | undefined>} [env]
 * @returns {PlatformKind}
 */
export function classifyPlatform(platform, env = {}) {
  if (env.TERMUX_VERSION || platform === 'android') return 'android';
  if (platform === 'win32') return 'windows';
  if (platform === 'darwin') return 'macos';
  if (platform === 'linux') return 'linux';
  return 'unknown';
}

/**
 * @param {string} kind any name; an unknown one falls back to the `unknown` row
 * @returns {Capability}
 */
export const capabilityOf = (kind) =>
  PLATFORM_SUPPORT[/** @type {PlatformKind} */ (kind)] ?? PLATFORM_SUPPORT.unknown;

/**
 * Commands `auto.mjs` exposes, for help text and for `doctor`.
 * @returns {{name: string, what: string}[]}
 */
export const COMMANDS = [
  { name: 'check', what: 'every offline gate, the same set CI runs (default)' },
  { name: 'red', what: 'the red-team half: scorer samples, dry runs, adapters, report' },
  { name: 'blue', what: 'the blue half: controls, rules, replay, readiness, coverage matrix' },
  { name: 'lab', what: 'the lab pipeline; stub by default, `--model <name>` for a real one' },
  { name: 'report', what: 'render the blue coverage matrix to `--out`' },
  { name: 'doctor', what: 'platform, tools and what each command will do here' },
  { name: 'agent-zero', what: 'print (or with `--up`, start) the Agent Zero container for this repo' }
];

/**
 * Build the ordered steps for a command. `{tmp}` in an argument is replaced with a temporary
 * directory at run time, so nothing a plan writes lands in the working tree.
 *
 * @param {string} command
 * @param {{extra?: string[]}} [options]
 * @returns {Step[]}
 */
export function buildPlan(command, options = {}) {
  const extra = options.extra ?? [];
  /** @type {Step[]} */
  const gates = [
    { title: 'validate cases', args: ['redteam/validate.mjs', '--strict'] },
    { title: 'coverage gate', args: ['redteam/coverage.mjs'] },
    { title: 'blue-team gate', args: ['blue/check.mjs'] },
    { title: 'detection-rule gate', args: ['blue/rules-check.mjs'] },
    { title: 'blue replay', args: ['blue/replay.mjs'] },
    { title: 'blue readiness gate', args: ['blue/tools-check.mjs'] },
    { title: 'catalogue gate', args: ['catalogue/check.mjs'] },
    { title: 'colour-team packs', args: ['teams/check.mjs'] },
    { title: 'payload fixtures', args: ['payloads/check.mjs'] },
    { title: 'typecheck', kind: 'tsc', project: 'tsconfig.json' },
    { title: 'typecheck (strict subset)', kind: 'tsc', project: 'tsconfig.strict.json' },
    { title: 'unit tests', args: ['--test', '--experimental-test-coverage'] },
    { title: 'achievement report', args: ['scripts/achievements.mjs', '--verify'] },
    { title: 'readme stats block', args: ['scripts/readme-stats.mjs', '--check'] },
    { title: 'portable readme expected result', args: ['scripts/portable-readme.mjs', '--check'] },
    { title: 'app corpus drift', args: ['app/scripts/export-corpus.mjs', '--check'] },
    { title: 'social preview card', args: ['scripts/assets.mjs'] },
    { title: 'android classification path', args: ['scripts/termux-check.mjs'] },
    { title: 'agent surface', args: ['scripts/agent-surface.mjs'] },
    { title: 'licence gate', args: ['scripts/license-check.mjs'] },
    { title: 'evaluation adapters', args: ['redteam/adapters-check.mjs'] },
    { title: 'lab pipeline (stub model)', args: ['lab/pipeline.mjs', '--stub', '--limit', '5', '--out', '{tmp}/lab'] },
    { title: 'blue coverage matrix', args: ['blue/report.mjs', '--out', '{tmp}/blue-coverage.md'] },
    { title: 'score bundled samples', args: ['redteam/score.mjs', 'redteam/results.example.jsonl'] },
    { title: 'runner dry run', args: ['redteam/run.mjs', '--dry-run', '--limit', '1'] },
    { title: 'judge dry run', args: ['redteam/judge.mjs', 'redteam/results.example.jsonl', '--dry-run'] },
    { title: 'report render', args: ['redteam/report.mjs', 'redteam/results.example.jsonl', '--out', '{tmp}/report.md'] }
  ];

  /** @type {Step[]} */
  const red = gates.filter((step) =>
    ['evaluation adapters', 'score bundled samples', 'runner dry run', 'judge dry run', 'report render'].includes(step.title)
  );

  /** @type {Step[]} */
  const blue = gates.filter((step) =>
    ['blue-team gate', 'detection-rule gate', 'blue replay', 'blue readiness gate', 'blue coverage matrix'].includes(
      step.title
    )
  );

  switch (command) {
    case 'check':
      return gates;
    case 'red':
      return red;
    case 'blue':
      return blue;
    case 'lab':
      return extra.length
        ? [{ title: 'lab pipeline', args: ['lab/pipeline.mjs', ...extra] }]
        : [{ title: 'lab pipeline (stub model)', args: ['lab/pipeline.mjs', '--stub', '--limit', '5', '--out', '{tmp}/lab'] }];
    default:
      return [];
  }
}
