#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Turn the repository's data files into one JSON module the app can bundle.
 *
 *   node app/scripts/export-corpus.mjs           # write src/generated/corpus.json
 *   node app/scripts/export-corpus.mjs --check   # fail when the file is stale
 *
 * The app ships offline and has no filesystem access to the repository, so the data has to
 * be copied into the bundle at build time. Copying invites drift: a case added to
 * `redteam/cases.jsonl` would never reach the app. `--check` is the answer — it regenerates
 * the file in memory and fails when the committed copy differs, so CI catches the drift
 * before a release, and `npm run build` runs it first for the same reason.
 *
 * The join the app displays — every red-team tool with its blue-team control — is also
 * verified here, because the app has no gate of its own once it is installed on a phone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** @type {string} */
const outFile = path.resolve(root, 'app', 'src', 'generated', 'corpus.json');

/**
 * @param {string} relative
 * @returns {any}
 */
const readJson = (relative) => JSON.parse(fs.readFileSync(path.resolve(root, relative), 'utf8'));

/**
 * @param {string} relative
 * @returns {any[]}
 */
const readJsonl = (relative) =>
  fs
    .readFileSync(path.resolve(root, relative), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${relative} line ${index + 1} is not JSON: ${/** @type {Error} */ (error).message}`);
      }
    });

const pkg = readJson('package.json');
const cases = readJsonl('redteam/cases.jsonl');
const tools = readJson('redteam/tools.json');
const controls = readJson('blue/controls.json');
const blueTools = readJson('blue/tools.json');
const playbooks = readJson('blue/playbooks.json');
const payloads = readJson('payloads/xss.json').fixtures;
const colours = readJson('teams/colours.json');

/** @type {string[]} */
const errors = [];

if (!Array.isArray(cases) || cases.length === 0) errors.push('no cases found in redteam/cases.jsonl');
if (!Array.isArray(tools) || tools.length === 0) errors.push('no tools found in redteam/tools.json');
if (!Array.isArray(controls) || controls.length === 0) errors.push('no controls found in blue/controls.json');
if (!Array.isArray(payloads) || payloads.length === 0) errors.push('no fixtures found in payloads/xss.json');

const caseIds = new Set(cases.map((entry) => entry.id));
const controlByCase = new Map(controls.map((entry) => [entry.case, entry]));
const playbookByTechnique = new Map(playbooks.map((entry) => [entry.technique, entry]));

for (const tool of tools) {
  if (!caseIds.has(tool.case)) errors.push(`${tool.name}: case ${tool.case} is missing from redteam/cases.jsonl`);
  if (!controlByCase.has(tool.case)) errors.push(`${tool.name}: no blue-team control for ${tool.case}`);
}

for (const control of controls) {
  for (const technique of control.mitre ?? []) {
    if (!playbookByTechnique.has(technique)) errors.push(`${control.tool}: ATT&CK ${technique} has no playbook`);
  }
}

if (errors.length) {
  for (const message of errors) console.error(`error ${message}`);
  process.exit(1);
}

/**
 * The app shows one row per red-team tool, with the blue-team control beside it. Both files
 * are keyed by case id, so the join is explicit rather than positional.
 * @returns {any[]}
 */
const joinedTools = tools.map((tool) => {
  const control = controlByCase.get(tool.case);
  return {
    case: tool.case,
    name: tool.name,
    listedAs: tool.listedAs,
    status: tool.status,
    licenceGated: tool.licenceGated === true,
    aliases: tool.aliases ?? [],
    source: tool.source,
    control: control
      ? { detect: control.detect ?? [], harden: control.harden ?? [], mitre: control.mitre ?? [], note: control.note ?? '' }
      : null
  };
});

const corpus = {
  about: {
    name: 'Hacking-Prompt',
    version: pkg.version,
    codeLicence: pkg.license,
    corpusLicence: 'CC-BY-4.0',
    repository: 'https://github.com/iamtanzir/Hacking-Prompt',
    note: 'Read-only, offline copy of the corpus. The app shows what the repository data says; it does not run a model and does not send anything anywhere.'
  },
  counts: {
    cases: cases.length,
    tools: joinedTools.length,
    controls: controls.length,
    blueTools: blueTools.length,
    playbooks: playbooks.length,
    payloads: payloads.length,
    categories: new Set(cases.map((entry) => entry.category)).size
  },
  cases,
  tools: joinedTools,
  blueTools,
  playbooks,
  payloads,
  colours: colours.colours ?? colours
};

const text = `${JSON.stringify(corpus, null, 2)}\n`;
const checkOnly = process.argv.includes('--check');

if (checkOnly) {
  const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
  if (current !== text) {
    console.error(
      `error app/src/generated/corpus.json is stale. Run \`node app/scripts/export-corpus.mjs\` and commit the result.`
    );
    process.exit(1);
  }
  console.log(
    `app corpus ok — ${corpus.counts.cases} cases, ${corpus.counts.tools} tools, ` +
      `${corpus.counts.controls} controls, ${corpus.counts.payloads} fixtures`
  );
} else {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, text);
  console.log(
    `wrote app/src/generated/corpus.json — ${corpus.counts.cases} cases, ${corpus.counts.tools} tools, ` +
      `${corpus.counts.controls} controls, ${corpus.counts.payloads} fixtures`
  );
}
