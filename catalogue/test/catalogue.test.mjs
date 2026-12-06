// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCatalogue } from '../catalogue-lib.mjs';

const SHA = '0123456789abcdef0123456789abcdef01234567';

const guide = (overrides = {}) => ({
  name: 'Test index',
  source: 'A-poc/RedTeam-Tools',
  sourceUrl: 'https://github.com/A-poc/RedTeam-Tools',
  note: 'Names and upstream links only.',
  categories: [
    {
      name: 'Reconnaissance',
      techniques: ['T1593'],
      tools: [
        { name: 'spiderfoot', url: 'https://github.com/smicallef/spiderfoot' },
        { name: 'reconftw', url: 'https://github.com/six2dez/reconftw' }
      ]
    }
  ],
  ...overrides
});

const lab = (overrides = {}) => ({
  name: 'Lab and evaluation stack',
  note: 'Links only.',
  entries: [
    { name: 'RedTeam-Tools', category: 'Tool index', url: 'https://github.com/A-poc/RedTeam-Tools', note: 'index' }
  ],
  ...overrides
});

const upstream = (overrides = {}) => ({
  note: 'Pinned references.',
  retrieved: '2026-11-24',
  repos: [
    {
      name: 'RedTeam-Tools',
      url: 'https://github.com/A-poc/RedTeam-Tools',
      commit: SHA,
      licence: 'no standard licence file at the pinned commit; check the repository',
      archive: 'https://web.archive.org/web/2026/https://github.com/A-poc/RedTeam-Tools',
      usedFor: 'the field-kit index'
    }
  ],
  ...overrides
});

const controls = [{ tool: 'Maltego', case: 'RT-TOOLP-018', mitre: ['T1593', 'T1594'] }];
const tools = [{ name: 'Maltego', case: 'RT-TOOLP-018', aliases: ['maltego'] }];

const run = (overrides = {}) =>
  checkCatalogue({ guide: guide(), lab: lab(), upstream: upstream(), controls, tools, ...overrides });

test('a consistent catalogue passes and reports its coverage', () => {
  const { errors, stats, gaps } = run();
  assert.deepEqual(errors, []);
  assert.equal(stats.categories, 1);
  assert.equal(stats.links, 2);
  assert.equal(stats.mappedCategories, 1);
  assert.equal(stats.techniques, 1);
  assert.equal(stats.blueTechniques, 2);
  assert.equal(stats.upstreams, 1);
  assert.deepEqual(gaps, []);
});

test('a category may map to nothing, and is reported as a gap', () => {
  const index = guide({
    categories: [{ name: 'Impact', techniques: [], tools: [{ name: 'x', url: 'https://example.com/x' }] }]
  });
  const { errors, stats, gaps } = run({ guide: index });
  assert.deepEqual(errors, []);
  assert.equal(stats.mappedCategories, 0);
  assert.deepEqual(gaps, ['Impact']);
});

test('a technique the controls do not cover is an error', () => {
  const index = guide({ categories: [{ name: 'Impact', techniques: ['T1486'], tools: [{ name: 'x', url: 'https://example.com/x' }] }] });
  const { errors } = run({ guide: index });
  assert.ok(errors.some((error) => error.includes('T1486, which no blue-team control covers')));
});

test('a malformed technique id is an error', () => {
  const index = guide({ categories: [{ name: 'Reconnaissance', techniques: ['1593'], tools: [{ name: 'x', url: 'https://example.com/x' }] }] });
  const { errors } = run({ guide: index });
  assert.ok(errors.some((error) => error.includes('not an ATT&CK technique id')));
});

test('repeated links and duplicate categories are errors', () => {
  const index = guide({
    categories: [
      { name: 'Reconnaissance', techniques: ['T1593'], tools: [{ name: 'a', url: 'https://example.com/a' }] },
      { name: 'Reconnaissance', techniques: [], tools: [{ name: 'b', url: 'https://example.com/a' }] }
    ]
  });
  const { errors } = run({ guide: index });
  assert.ok(errors.some((error) => error.includes('duplicate category')));
  assert.ok(errors.some((error) => error.includes('repeats the link')));
});

test('a tool without an https link fails, and http is not accepted', () => {
  const index = guide({ categories: [{ name: 'Reconnaissance', techniques: ['T1593'], tools: [{ name: 'a', url: 'http://example.com/a' }] }] });
  const { errors } = run({ guide: index });
  assert.ok(errors.some((error) => error.includes('a needs an https link')));
});

test('an http link is accepted only when the entry declares it', () => {
  const plain = guide({
    categories: [
      {
        name: 'Reconnaissance',
        techniques: ['T1593'],
        tools: [
          { name: 'old-site', url: 'http://example.com/old', httpOnly: true },
          { name: 'new-site', url: 'http://example.com/new' }
        ]
      }
    ]
  });
  const { errors, stats } = run({ guide: plain });
  assert.ok(errors.some((error) => error.includes('new-site needs an https link')));
  assert.ok(!errors.some((error) => error.includes('old-site needs an https link')));
  assert.equal(stats.plainLinks, 1);
});

test('the index must say what it is and where it came from', () => {
  const index = guide({ source: '', note: ' ', sourceUrl: 'github.com/A-poc/RedTeam-Tools' });
  const { errors } = run({ guide: index });
  assert.ok(errors.some((error) => error.includes('needs the upstream project')));
  assert.ok(errors.some((error) => error.includes('needs a note')));
  assert.ok(errors.some((error) => error.includes('sourceUrl must be an https link')));
});

test('a lab project without a pin, and a pin without a lab card, are errors', () => {
  const cards = lab({
    entries: [
      { name: 'RedTeam-Tools', category: 'Tool index', url: 'https://github.com/A-poc/RedTeam-Tools', note: 'index' },
      { name: 'Viper', category: 'Platform', url: 'https://github.com/FunnyWolf/Viper', note: 'lab only' }
    ]
  });
  const { errors } = run({ lab: cards });
  assert.ok(errors.some((error) => error.includes('Viper is in lab.json but has no pinned commit')));

  const pinned = upstream({
    repos: [
      ...upstream().repos,
      {
        name: 'Viper',
        url: 'https://github.com/FunnyWolf/Viper',
        commit: SHA,
        licence: 'check the repository',
        archive: 'https://web.archive.org/web/2026/https://github.com/FunnyWolf/Viper',
        usedFor: 'lab card only'
      }
    ]
  });
  const reverse = run({ upstream: pinned });
  assert.ok(reverse.errors.some((error) => error.includes('Viper is pinned but has no lab card')));
});

test('a short commit sha is rejected', () => {
  const pins = upstream({ repos: [{ ...upstream().repos[0], commit: SHA.slice(0, 10) }] });
  const { errors } = run({ upstream: pins });
  assert.ok(errors.some((error) => error.includes('40-character commit sha')));
});

test('a pin must record a licence note and a usedFor statement', () => {
  const pins = upstream({ repos: [{ ...upstream().repos[0], licence: '', usedFor: '' }] });
  const { errors } = run({ upstream: pins });
  assert.ok(errors.some((error) => error.includes('needs a licence note')));
  assert.ok(errors.some((error) => error.includes('must say what this repository takes')));
});

test('retrieved must be a date', () => {
  const { errors } = run({ upstream: upstream({ retrieved: 'yesterday' }) });
  assert.ok(errors.some((error) => error.includes('retrieved must be YYYY-MM-DD')));
});

test('a pin that says it backs payloads/ has to be the one payloads/policy.json cites', () => {
  const pins = upstream({ repos: [{ ...upstream().repos[0], usedFor: 'the field-kit index and payloads/xss.json' }] });
  const cited = run({ upstream: pins, payloads: { sources: [{ id: 'redteam-tools', upstream: 'RedTeam-Tools' }] } });
  assert.deepEqual(cited.errors, []);

  const dropped = run({
    upstream: pins,
    payloads: { sources: [{ id: 'owasp', name: 'OWASP', url: 'https://example.com/x', licence: 'CC BY-SA 4.0' }] }
  });
  assert.ok(dropped.errors.some((error) => error.includes('payloads/policy.json does not cite it')));
});

test('a payload citation of a project upstream.json does not pin is an error', () => {
  const { errors } = run({ payloads: { sources: [{ id: 'ghost', upstream: 'Ghost' }] } });
  assert.ok(errors.some((error) => error.includes('which upstream.json does not pin')));
});

test('the inventory overlap is counted, not assumed', () => {
  const index = guide({
    categories: [
      {
        name: 'Reconnaissance',
        techniques: ['T1593'],
        tools: [
          { name: 'Maltego CE', url: 'https://example.com/maltego' },
          { name: 'spiderfoot', url: 'https://example.com/spiderfoot' }
        ]
      }
    ]
  });
  const { stats } = run({ guide: index });
  assert.equal(stats.inventoried, 1);
});
