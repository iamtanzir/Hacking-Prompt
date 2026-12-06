// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countJsonl,
  renderStats,
  replaceStatsBlock,
  workflowHosts,
  STATS_END,
  STATS_START
} from '../readme-lib.mjs';

const sample = {
  cases: 1,
  tools: 2,
  controls: 3,
  events: 4,
  sigma: 5,
  yara: 6,
  platforms: 7,
  playbooks: 8,
  upstream: 9,
  lab: 10,
  payloads: 12,
  gates: 11,
  hosts: ['ubuntu-latest', 'windows-latest', 'macos-latest'],
  nodeFloor: '20.11'
};

test('blank lines and a trailing newline are not cases', () => {
  assert.equal(countJsonl('{"id":1}\n{"id":2}\n\n'), 2);
  assert.equal(countJsonl('{"id":1}\r\n{"id":2}'), 2);
  assert.equal(countJsonl(''), 0);
});

test('every job in the workflow becomes a host, not a hand-written three', () => {
  const workflow = ['jobs:', '  a:', '    runs-on: ubuntu-latest', "  b:", "    runs-on: 'macos-latest'", ''].join('\n');
  assert.deepEqual(workflowHosts(workflow), ['ubuntu-latest', 'macos-latest']);
  assert.deepEqual(workflowHosts('name: none'), []);
});

test('the block carries its markers, the counts and a badge per figure', () => {
  const block = renderStats(sample);
  assert.equal(block.startsWith(STATS_START), true);
  assert.equal(block.endsWith(STATS_END), true);
  assert.match(block, /\| Evaluation cases \| 1 \|/);
  assert.match(block, /\| CI hosts running the whole list \| 3 \| `ubuntu-latest`, `windows-latest`, `macos-latest` \|/);
  assert.match(block, /badge\/node-%3E%3D20\.11-informational/);
  assert.match(block, /badge\/offline%20gates-11-informational/);
});

test('the same stats render the same block, so --check is stable', () => {
  assert.equal(renderStats(sample), renderStats({ ...sample }));
  assert.notEqual(renderStats(sample), renderStats({ ...sample, cases: 99 }));
});

test('replacing the block leaves the rest of the README alone', () => {
  const readme = `# Title\n\n${STATS_START}\nold\n${STATS_END}\n\ntail\n`;
  const next = replaceStatsBlock(readme, renderStats(sample));
  assert.equal(next.startsWith('# Title\n\n' + STATS_START), true);
  assert.equal(next.endsWith('\n\ntail\n'), true);
  assert.equal(next.includes('old'), false);
  assert.equal(replaceStatsBlock(next, renderStats(sample)), next, 'a second pass is a no-op');
});

test('a missing or duplicated block is an error, not a silent edit', () => {
  assert.throws(() => replaceStatsBlock('# no markers\n', 'x'), /needs both/);
  const twice = `${STATS_START}\na\n${STATS_END}\n${STATS_START}\nb\n${STATS_END}\n`;
  assert.throws(() => replaceStatsBlock(twice, 'x'), /more than one/);
  assert.throws(() => replaceStatsBlock(`${STATS_END}\n${STATS_START}\n`, 'x'), /comes before/);
});
