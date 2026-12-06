// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFrontmatter, scanFile } from '../agent-surface-lib.mjs';

/** @param {string} text @returns {import('../agent-surface-lib.mjs').Finding[]} */
const scanSkill = (text) => scanFile({ path: '.agents/skills/x/SKILL.md', text });

test('a key appended to another key is not a frontmatter key', () => {
  const swallowed = parseFrontmatter('---\nname: x\ndescription: y license: MIT\n---\n');
  assert.equal(swallowed.keys.get('license'), undefined);
  const own = parseFrontmatter('---\nname: x\ndescription: y\nlicense: MIT\n---\n');
  assert.equal(own.keys.get('license'), 'MIT');
});

test('a swallowed key is an error, and an own key is not', () => {
  const swallowed = scanSkill('---\nname: x\ndescription: y license: MIT\n---\n');
  const finding = swallowed.find((entry) => entry.id === 'frontmatter-inline-key');
  assert.equal(finding?.level, 'error');
  assert.match(finding?.message ?? '', /license/);

  const own = scanSkill('---\nname: x\ndescription: y\nlicense: MIT\n---\n');
  assert.deepEqual(own, []);
});

test('prose after a colon is not a swallowed key', () => {
  const prose = scanSkill('---\nname: x\ndescription: use it for step 1: read the file\n---\n');
  assert.ok(!prose.some((entry) => entry.id === 'frontmatter-inline-key'));
});
