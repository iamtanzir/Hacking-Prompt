#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Detection-rule coverage gate for the blue-team rule pack.
 *
 *   node blue/rules-check.mjs
 *
 * Fails when a technique used by `controls.json` has no Sigma or YARA rule, when
 * a rule maps to a technique the controls do not use, when two rules claim the
 * same technique, or when a rule is missing structure the pack relies on. The
 * rule lives in rules-lib.mjs so it can be unit tested without the filesystem.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRules } from './rules-lib.mjs';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const root = path.join(here, '..');

/** @type {{tool: string, case: string, mitre: string[]}[]} */
const controls = JSON.parse(fs.readFileSync(path.join(here, 'controls.json'), 'utf8'));
if (!Array.isArray(controls)) throw new Error('blue/controls.json must be an array');

/**
 * @param {string} family
 * @param {string} extension
 * @returns {{path: string, text: string}[]}
 */
const load = (family, extension) => {
  const dir = path.join(here, 'rules', family);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(extension))
    .sort()
    .map((name) => ({
      path: `${family}/${name}`,
      text: fs.readFileSync(path.join(dir, name), 'utf8')
    }));
};

const sigma = load('sigma', '.yml');
const yara = load('yara', '.yar');

const { errors, stats } = checkRules(controls, sigma, yara);

for (const error of errors) console.error(`error ${error}`);

console.log(
  `${stats.techniques} techniques from ${stats.cases} cases, ` +
    `${stats.sigma} Sigma and ${stats.yara} YARA rules in blue/rules/`
);
console.log(errors.length ? `${errors.length} error(s)` : 'each technique has one rule per pack');
console.log(`see ${path.relative(root, path.join(here, 'README.md'))} for the mapping and tuning notes`);

process.exit(errors.length ? 1 : 0);
