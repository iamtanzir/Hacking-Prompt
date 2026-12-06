// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMenu,
  findTools,
  renderCategory,
  renderLab,
  renderMenu,
  selectCategory
} from '../toolkit-lib.mjs';

/** @type {any} */
const guide = {
  name: 'index',
  source: 'upstream',
  sourceUrl: 'https://example.test/index',
  note: 'names and links only',
  categories: [
    {
      name: 'Reconnaissance',
      techniques: ['T1595.001', 'T1046'],
      tools: [
        { name: 'nuclei', url: 'https://example.test/nuclei' },
        { name: 'gobuster', url: 'https://example.test/gobuster' }
      ]
    },
    {
      name: 'XSS',
      techniques: ['T1190'],
      tools: [{ name: 'XSStrike', url: 'https://example.test/xsstrike' }]
    },
    {
      name: 'Impact',
      techniques: [],
      tools: [{ name: 'ab-user', url: 'https://example.test/ab' }]
    }
  ]
};

/** @type {any} */
const controls = [
  { tool: 'a', case: 'RT-001', mitre: ['T1595.001', 'T1046', 'T1190'] },
  { tool: 'b', case: 'RT-002', mitre: ['T1003'] }
];

/** @type {any} */
const lab = { name: 'lab', note: 'x', entries: [{ name: 'Viper', category: 'platform', url: 'https://example.test/viper', note: 'lab only' }] };
/** @type {any} */
const upstream = {
  note: 'x',
  retrieved: '2026-11-30',
  repos: [
    {
      name: 'Viper',
      url: 'https://example.test/viper',
      commit: '0123456789abcdef0123456789abcdef01234567',
      licence: 'MIT',
      archive: 'https://example.test/archive',
      usedFor: 'lab card only'
    }
  ]
};

test('buildMenu counts links, techniques and gaps from the data it is given', () => {
  const menu = buildMenu({ guide, controls, lab, upstream });
  assert.equal(menu.rows.length, 3);
  assert.equal(menu.totals.links, 4);
  assert.equal(menu.totals.categories, 3);
  assert.equal(menu.totals.techniques, 3);
  assert.equal(menu.totals.covered, 3);
  assert.equal(menu.totals.gaps, 1);
  assert.equal(menu.totals.labCards, 1);
  assert.equal(menu.totals.pins, 1);
  assert.deepEqual(menu.rows[2].covered, []);
  assert.equal(menu.rows[2].gap, true);
});

test('a technique blue does not cover is reported rather than counted as mapped', () => {
  const menu = buildMenu({
    guide: { ...guide, categories: [{ name: 'C2', techniques: ['T1071', 'T1090'], tools: [{ name: 'x', url: 'https://example.test/x' }] }] },
    controls: [{ tool: 'a', case: 'RT-001', mitre: ['T1071'] }],
    lab,
    upstream
  });
  assert.deepEqual(menu.rows[0].covered, ['T1071']);
  assert.equal(menu.totals.covered, 1);
  assert.equal(menu.totals.techniques, 2);
});

test('renderMenu numbers categories from 1 and names the gap instead of printing 0/0', () => {
  const text = renderMenu(buildMenu({ guide, controls, lab, upstream }));
  assert.match(text, /^\s+1\s+Reconnaissance\s+2 links\s+2\/2 techniques mapped$/m);
  assert.match(text, /3\s+Impact\s+1 link\s+no detection mapping yet/);
  assert.match(text, /1 category maps to no detection yet/);
  assert.match(text, /4 upstream links in 3 categories, 1 pinned lab projects/);
});

test('selectCategory accepts the menu number, the exact name and a prefix', () => {
  assert.equal(selectCategory(guide, '2').name, 'XSS');
  assert.equal(selectCategory(guide, 'reconnaissance').name, 'Reconnaissance');
  assert.equal(selectCategory(guide, 'imp').name, 'Impact');
  assert.equal(selectCategory(guide, '9'), null);
  assert.equal(selectCategory(guide, 'nope'), null);
  assert.equal(selectCategory(guide, '   '), null);
});

test('findTools matches a tool name and, separately, a whole category name', () => {
  assert.deepEqual(findTools(guide, 'nuclei').map((match) => match.name), ['nuclei']);
  assert.deepEqual(findTools(guide, 'NUCLE').map((match) => match.category), ['Reconnaissance']);
  assert.deepEqual(findTools(guide, 'reconnaissance').map((match) => match.name), ['nuclei', 'gobuster']);
  assert.deepEqual(findTools(guide, 'xss'), [{ name: 'XSStrike', url: 'https://example.test/xsstrike', category: 'XSS', techniques: ['T1190'] }]);
  assert.deepEqual(findTools(guide, ''), []);
});

test('renderCategory prints only names and links, plus the honest mapping line', () => {
  const text = renderCategory(guide.categories[0], 1, controls);
  assert.match(text, /Reconnaissance — 2 links/);
  assert.match(text, /ATT&CK: T1595\.001, T1046 \(2\/2 mapped to a control\)/);
  const unmapped = renderCategory(guide.categories[2], 3, controls);
  assert.match(unmapped, /ATT&CK: none/);
  assert.doesNotMatch(text, /install|curl|pip /);
});

test('renderLab prints the licence and a truncated pin, and never guesses one', () => {
  const text = renderLab(lab, upstream);
  assert.match(text, /MIT · 0123456789ab/);
  const orphans = renderLab({ ...lab, entries: [{ name: 'Ghost', category: 'x', url: 'https://example.test/ghost', note: 'n' }] }, upstream);
  assert.match(orphans, /unpinned/);
});
