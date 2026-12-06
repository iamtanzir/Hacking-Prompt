#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The index as a menu.
 *
 *   node catalogue/toolkit.mjs                  numbered categories, links, mapped techniques
 *   node catalogue/toolkit.mjs <n|category>     every link inside one category
 *   node catalogue/toolkit.mjs --search <text>  tools by name, or a whole matching category
 *   node catalogue/toolkit.mjs --lab            the lab cards, their licences and pins
 *
 * This is what an all-in-one toolkit's front screen is — a numbered category menu — over the
 * names and links this repository already checks, and nothing else: no install step, no
 * command to copy, no payload. The rules live in `toolkit-lib.mjs` (unit tested); this file
 * only reads the data files and parses arguments.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildMenu,
  findTools,
  renderCategory,
  renderLab,
  renderMenu,
  selectCategory
} from './toolkit-lib.mjs';

/** @type {string} */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** @type {string[]} */
const args = process.argv.slice(2);

/**
 * @param {string} relative
 * @returns {any}
 */
const read = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));

const guide = read('catalogue/redteam-tools.json');
const controls = read('blue/controls.json');
const lab = read('catalogue/lab.json');
const upstream = read('catalogue/upstream.json');

/**
 * @param {string} text
 * @param {string[]} [options]
 * @returns {never}
 */
function stop(text, options = []) {
  console.error(text);
  for (const option of options) console.error(`  ${option}`);
  process.exit(1);
}

const menu = buildMenu({ guide, controls, lab, upstream });
const header = [
  'HACKING-PROMPT TOOLKIT',
  `${menu.totals.links} upstream projects · ${menu.totals.categories} categories · ` +
    `${menu.totals.labCards} lab cards · ${menu.totals.techniques} ATT&CK techniques`,
  'names and links only — this menu installs nothing, and every project keeps its own licence',
  ''
].join('\n');

if (args.length === 0) {
  console.log(header);
  console.log(renderMenu(menu));
  console.log('');
  console.log('  open a category: node catalogue/toolkit.mjs 1');
  console.log('  find a tool:     node catalogue/toolkit.mjs --search nuclei');
  console.log('  lab cards:       node catalogue/toolkit.mjs --lab');
  process.exit(0);
}

if (args[0] === '--search') {
  const term = args.slice(1).join(' ').trim();
  if (!term) stop('--search needs a term', ['node catalogue/toolkit.mjs --search nuclei']);
  const matches = findTools(guide, term);
  if (matches.length === 0) {
    stop(`nothing matches "${term}"`, ['the index is a name and link list, not a search engine']);
  }
  console.log(header);
  console.log(`  ${matches.length} ${matches.length === 1 ? 'match' : 'matches'} for "${term}"`);
  console.log('');
  const width = Math.max(...matches.map((match) => match.name.length));
  for (const match of matches) {
    const mapping = match.techniques.length
      ? `${match.techniques.length} technique(s)`
      : 'no detection mapping yet';
    console.log(`   ${match.name.padEnd(width)}  ${match.category} · ${mapping}`);
    console.log(`   ${''.padEnd(width)}  ${match.url}`);
  }
  process.exit(0);
}

if (args[0] === '--lab') {
  console.log(header);
  console.log(renderLab(lab, upstream));
  console.log('');
  console.log('  a card is a citation: the project runs in your own lab, under its own licence');
  process.exit(0);
}

if (args[0].startsWith('-')) {
  stop(`unknown option "${args[0]}"`, [
    'usage: node catalogue/toolkit.mjs [<n|category> | --search <text> | --lab]'
  ]);
}

const category = selectCategory(guide, args.join(' '));
if (!category) {
  stop(`no category called "${args.join(' ')}"`, ['node catalogue/toolkit.mjs — to see the list']);
}

const position = guide.categories.findIndex((entry) => entry.name === category.name) + 1;
console.log(header);
console.log(renderCategory(category, position, controls));
process.exit(0);
