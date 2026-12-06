#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Keep the README's "at a glance" block true.
 *
 *   node scripts/readme-stats.mjs --check    # default: fail if the README is stale
 *   node scripts/readme-stats.mjs --write    # rewrite the marked block from the files
 *   node scripts/readme-stats.mjs --print    # render the block to stdout
 *
 * Every number comes from a data file that another gate already validates, so this is a
 * second reading of the same facts rather than a new claim: if `redteam/cases.jsonl`
 * gains a case, `--check` fails until the block is regenerated. No git, no network, no
 * clock — unlike the achievement report, the output does not depend on history depth,
 * so it behaves the same in a shallow CI checkout.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlan } from './auto-lib.mjs';
import { countJsonl, renderStats, replaceStatsBlock, workflowHosts } from './readme-lib.mjs';

/** @type {string} */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** @type {string[]} */
const args = process.argv.slice(2);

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
 * @param {string} relative
 * @returns {number}
 */
const countRules = (relative) =>
  fs.readdirSync(path.resolve(root, relative)).filter((file) => /(\.ya?ml|\.yar)$/.test(file)).length;

const packageJson = readJson('package.json');

/** @type {import('./readme-lib.mjs').Stats} */
const stats = {
  cases: countJsonl(read('redteam/cases.jsonl')),
  tools: readJson('redteam/tools.json').length,
  controls: readJson('blue/controls.json').length,
  events: countJsonl(read('blue/cases.jsonl')),
  sigma: countRules('blue/rules/sigma'),
  yara: countRules('blue/rules/yara'),
  platforms: readJson('blue/tools.json').length,
  playbooks: readJson('blue/playbooks.json').length,
  upstream: readJson('catalogue/redteam-tools.json').categories.reduce(
    (total, /** @type {{tools?: unknown[]}} */ category) => total + (category.tools?.length ?? 0),
    0
  ),
  lab: readJson('catalogue/lab.json').entries.length,
  payloads: readJson('payloads/xss.json').fixtures.length,
  gates: buildPlan('check').length,
  hosts: workflowHosts(read('.github/workflows/redteam.yml')),
  nodeFloor: String(packageJson.engines?.node ?? '').replace(/[^\d.]/g, '')
};

const block = renderStats(stats);
const readmePath = 'README.md';
const readme = read(readmePath);

if (args.includes('--print')) {
  process.stdout.write(`${block}\n`);
} else if (args.includes('--write')) {
  const next = replaceStatsBlock(readme, block);
  fs.writeFileSync(path.resolve(root, readmePath), next, 'utf8');
  console.log(`wrote ${readmePath} (${stats.gates} gates, ${stats.hosts.length} CI hosts)`);
} else {
  const expected = replaceStatsBlock(readme, block);
  if (expected !== readme) {
    console.error(`error ${readmePath} stats block is stale — regenerate it with: node scripts/readme-stats.mjs --write`);
    process.exit(1);
  }
  console.log(
    `readme stats ok — ${stats.cases} cases, ${stats.controls} controls, ${stats.events} replay events, ` +
      `${stats.upstream} catalogued projects, ${stats.gates} gates on ${stats.hosts.length} CI hosts`
  );
}
