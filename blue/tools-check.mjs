#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Blue-readiness gate: can you see each technique, and do you know what to do first?
 *
 *   node blue/tools-check.mjs
 *
 * Two questions, one gate:
 *   1. `blue/tools.json` — every ATT&CK technique the controls map to is covered by at
 *      least one platform that produces or queries telemetry. A rule pack or a scanner
 *      does not count: it cannot tell you what happened on your estate.
 *   2. `blue/playbooks.json` — every one of those techniques has exactly one first-hour
 *      playbook, with a containment step, a collection list and an escalation condition.
 *
 * The rules live in `tools-lib.mjs` (inventory) and `playbooks-lib.mjs` (response), so both
 * are unit tested. This file loads the data and prints the result.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBlueTools } from './tools-lib.mjs';
import { checkPlaybooks } from './playbooks-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * @param {string} name
 * @returns {any}
 */
const read = (name) => JSON.parse(fs.readFileSync(path.join(here, name), 'utf8'));

const controls = read('controls.json');
const techniques = [...new Set(controls.flatMap((/** @type {any} */ control) => control.mitre || []))];

const tools = checkBlueTools(read('tools.json'), techniques);
const playbooks = checkPlaybooks(read('playbooks.json'), techniques);

const errors = [...tools.errors, ...playbooks.errors];
for (const error of errors) console.error(`error ${error}`);

console.log(
  `${tools.stats.tools} platforms (${tools.stats.openSource} open source), ` +
    `${tools.stats.techniques}/${techniques.length} techniques with telemetry, ` +
    `${playbooks.stats.playbooks} first-hour playbooks`
);
console.log(errors.length ? `${errors.length} error(s)` : 'every control has eyes on it and a first hour');
process.exit(errors.length ? 1 : 0);
