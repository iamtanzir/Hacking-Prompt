#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Catalogue gate.
 *
 *   node catalogue/check.mjs
 *
 * Checks the pinned upstream projects this repository indexes and the 121-link
 * index built from RedTeam-Tools: every link is https and unique, every category
 * maps only to ATT&CK techniques the blue-team controls cover, and every project
 * is pinned to a commit with a licence note and an archive fallback. Categories
 * that map to no technique are printed as gaps instead of being counted as
 * covered — the index describes the landscape, it does not claim detection for
 * all of it.
 *
 * The rule lives in catalogue-lib.mjs so it can be unit tested.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCatalogue } from './catalogue-lib.mjs';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const root = path.join(here, '..');

/**
 * @param {string} relative
 * @returns {any}
 */
const read = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));

const tools = read('redteam/tools.json');

const { errors, stats, gaps } = checkCatalogue({
  guide: read('catalogue/redteam-tools.json'),
  lab: read('catalogue/lab.json'),
  upstream: read('catalogue/upstream.json'),
  controls: read('blue/controls.json'),
  tools,
  // The other half of the pin: payloads/policy.json cites a pinned project by name, so a
  // pin that says it backs payloads/ has to be cited there, and a citation has to resolve.
  payloads: read('payloads/policy.json')
});

for (const error of errors) console.error(`error ${error}`);

console.log(
  `${stats.links} upstream projects in ${stats.categories} categories, ` +
    `${stats.upstreams} pinned lab projects, ${stats.mappedCategories} categories mapped to ` +
    `${stats.techniques}/${stats.blueTechniques} ATT&CK techniques the controls cover`
);
console.log(
  `names and links only; ${stats.inventoried} of the ${tools.length} inventoried tools also appear in the index` +
    (stats.plainLinks ? `; ${stats.plainLinks} upstream project(s) are http-only and say so` : '')
);
if (gaps.length) {
  console.log(`no detection mapping yet: ${gaps.join(', ')}`);
}
console.log(errors.length ? `${errors.length} error(s)` : 'catalogue is consistent with the controls and the pins');

process.exit(errors.length ? 1 : 0);
