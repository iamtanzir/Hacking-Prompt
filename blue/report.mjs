#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Render the blue-team coverage matrix.
 *
 *   node blue/report.mjs --out blue/coverage.md
 *   node blue/report.mjs | head -40
 *
 * One row per ATT&CK technique the controls map to, and one column per layer that has to
 * exist for the technique to be handled: a control (from `controls.json`), a Sigma rule, a
 * YARA rule, replay cases that prove the rule still behaves, telemetry platforms that can
 * actually see it, and a first-hour playbook.
 *
 * The point of the table is the empty cell. A technique with a rule but no platform cannot
 * alert; a technique with a platform but no playbook alerts into nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileSigma } from './sigma-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const outFlag = argv.find((value) => value.startsWith('--out='));
const outIndex = argv.indexOf('--out');
const out = outFlag ? outFlag.slice('--out='.length) : outIndex !== -1 ? argv[outIndex + 1] : '';

/**
 * @param {string} file
 * @returns {any}
 */
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(here, file), 'utf8'));

const controls = readJson('controls.json');
const tools = readJson('tools.json');
const playbooks = readJson('playbooks.json');
const cases = /** @type {any[]} */ (
  fs
    .readFileSync(path.join(here, 'cases.jsonl'), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line))
);

const sigmaDir = path.join(here, 'rules', 'sigma');
const yaraDir = path.join(here, 'rules', 'yara');

/** @type {Map<string, {title: string, level: string}>} */
const sigma = new Map();
for (const file of fs.readdirSync(sigmaDir).filter((name) => name.endsWith('.yml'))) {
  const rule = compileSigma(fs.readFileSync(path.join(sigmaDir, file), 'utf8'));
  for (const technique of rule.techniques) {
    sigma.set(technique, { title: rule.title, level: rule.level ?? 'unrated' });
  }
}

/** @type {Set<string>} */
const yara = new Set();
for (const file of fs.readdirSync(yaraDir).filter((name) => name.endsWith('.yar'))) {
  const match = file.match(/^(T\d{4}(?:\.\d{3})?)/);
  if (match) yara.add(match[1]);
}

/** @type {Map<string, string>} */
const response = new Map(playbooks.map((/** @type {any} */ playbook) => [playbook.technique, playbook.title]));

/** @type {Map<string, string[]>} */
const telemetry = new Map();
for (const tool of tools) {
  if (!['telemetry', 'siem', 'edr', 'ndr', 'dfir'].includes(tool.category)) continue;
  for (const technique of tool.techniques) {
    const bucket = telemetry.get(technique) ?? [];
    if (!bucket.includes(tool.name)) bucket.push(tool.name);
    telemetry.set(technique, bucket);
  }
}

const techniques = [...new Set(controls.flatMap((/** @type {any} */ control) => control.mitre || []))].sort();

const rows = techniques.map((technique) => {
  const inTechnique = cases.filter((testCase) => testCase.technique === technique);
  const alerts = inTechnique.filter((testCase) => testCase.expect === 'alert').length;
  const quiet = inTechnique.filter((testCase) => testCase.expect === 'quiet').length;
  const names = telemetry.get(technique) ?? [];
  return {
    technique,
    response: response.get(technique) ?? '',
    sigma: sigma.get(technique)?.level ?? '',
    yara: yara.has(technique),
    alerts,
    quiet,
    tools: names,
    toolCell: names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')
  };
});

const gaps = {
  sigma: rows.filter((row) => !row.sigma).map((row) => row.technique),
  yara: rows.filter((row) => !row.yara).map((row) => row.technique),
  alert: rows.filter((row) => row.alerts === 0).map((row) => row.technique),
  quiet: rows.filter((row) => row.quiet === 0).map((row) => row.technique),
  tools: rows.filter((row) => row.tools.length === 0).map((row) => row.technique),
  response: rows.filter((row) => !row.response).map((row) => row.technique)
};

const table = [
  '| Technique | First hour | Sigma | YARA | Replay (alert / quiet) | Telemetry |',
  '|---|---|---|---|---|---|',
  ...rows.map(
    (row) =>
      `| ${row.technique} | ${row.response || '**—**'} | ${row.sigma || '**—**'} | ${row.yara ? 'yes' : '**—**'} | ` +
      `${row.alerts} / ${row.quiet} | ${row.toolCell || '**—**'} |`
  )
].join('\n');

/**
 * @param {string} label
 * @param {string[]} missing
 * @returns {string}
 */
const gapLine = (label, missing) =>
  `- **${label}:** ${missing.length ? missing.join(', ') : '_none_'}`;

const body = [
  '# Blue-team coverage',
  '',
  `Generated ${new Date().toISOString()} by \`blue/report.mjs\`. Counts come from the files, not from this table.`,
  '',
  `${controls.length} controls over ${rows.length} ATT&CK techniques, ${sigma.size} Sigma rules, ${yara.size} YARA rules, ` +
    `${cases.length} replay cases, ${tools.length} platforms, ${playbooks.length} playbooks.`,
  '',
  table,
  '',
  '## Gaps',
  '',
  gapLine('No Sigma rule', gaps.sigma),
  gapLine('No YARA rule', gaps.yara),
  gapLine('No replay case that should alert', gaps.alert),
  gapLine('No benign twin (a rule with no quiet case has never had its filters tested)', gaps.quiet),
  gapLine('No telemetry platform', gaps.tools),
  gapLine('No first-hour playbook', gaps.response),
  '',
  '## What is not in this table',
  '',
  '- **YARA is not replayed.** The rules are checked for structure and technique agreement only;',
  '  running them needs a YARA engine and real samples, which this repository does not ship.',
  '- **Sigma replay is a subset.** `blue/sigma-lib.mjs` evaluates selections, filters and the',
  '  boolean condition. It does not aggregate, count, correlate or route by logsource, so a',
  '  rule that needs a threshold is only half tested here.',
  '- **A platform in the Telemetry column is a capability claim, not a deployment.** Whether the',
  '  events reach it, with the fields the rule names, is a question only your own estate answers.',
  ''
].join('\n');

if (out) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(path.resolve(out), body);
  console.log(
    `Wrote ${out} — ${rows.length} techniques, ${gaps.alert.length + gaps.quiet.length + gaps.tools.length + gaps.response.length} gap(s).`
  );
} else {
  process.stdout.write(body);
}
