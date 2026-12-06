// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBlueTools, TELEMETRY_CATEGORIES } from '../tools-lib.mjs';
import { checkPlaybooks } from '../playbooks-lib.mjs';

const tool = (overrides = {}) => ({
  name: 'Zeek',
  category: 'ndr',
  licence: 'open',
  url: 'https://zeek.org/',
  brings: ['conn.log'],
  techniques: ['T1071'],
  ...overrides
});

const playbook = (overrides = {}) => ({
  technique: 'T1071',
  title: 'Command and control over an application protocol',
  first_hour: ['block the destination'],
  collect: ['proxy logs'],
  escalate_if: ['beacon shape'],
  ...overrides
});

test('a telemetry platform covers its technique', () => {
  const { errors, stats } = checkBlueTools([tool()], ['T1071']);
  assert.deepEqual(errors, []);
  assert.equal(stats.tools, 1);
  assert.equal(stats.openSource, 1);
  assert.equal(stats.techniques, 1);
  assert.equal(stats.blindSpots, 0);
});

test('a technique with no telemetry platform is a blind spot', () => {
  const { errors } = checkBlueTools([tool()], ['T1071', 'T1190']);
  assert.ok(errors.some((error) => error.includes('T1190: no telemetry')));
});

test('a detection-content pack cannot close a blind spot on its own', () => {
  assert.equal(TELEMETRY_CATEGORIES.has('detection-content'), false);
  const { errors } = checkBlueTools([tool({ category: 'detection-content' })], ['T1071']);
  assert.ok(errors.some((error) => error.includes('T1071: no telemetry')));
});

test('unknown categories, licences and non-https URLs are rejected', () => {
  const { errors } = checkBlueTools(
    [tool({ category: 'magic', licence: 'borrowed', url: 'http://zeek.org/' })],
    ['T1071']
  );
  assert.ok(errors.some((error) => error.includes('category "magic"')));
  assert.ok(errors.some((error) => error.includes('licence "borrowed"')));
  assert.ok(errors.some((error) => error.includes('https')));
});

test('a technique the controls do not cover cannot be claimed', () => {
  const { errors } = checkBlueTools([tool({ techniques: ['T1071', 'T9999'] })], ['T1071']);
  assert.ok(errors.some((error) => error.includes('T9999')));
});

test('duplicate platforms are rejected', () => {
  const { errors } = checkBlueTools([tool(), tool()], ['T1071']);
  assert.ok(errors.some((error) => error.includes('duplicate tool')));
});

test('every technique needs exactly one playbook with all three parts', () => {
  const { errors, stats } = checkPlaybooks([playbook()], ['T1071']);
  assert.deepEqual(errors, []);
  assert.equal(stats.playbooks, 1);
  assert.equal(stats.techniques, 1);

  const missing = checkPlaybooks([playbook()], ['T1071', 'T1190']).errors;
  assert.ok(missing.some((error) => error.includes('T1190: no first-hour playbook')));

  const duplicate = checkPlaybooks([playbook(), playbook()], ['T1071']).errors;
  assert.ok(duplicate.some((error) => error.includes('duplicate playbook')));
});

test('a playbook with an empty step list is rejected', () => {
  const { errors } = checkPlaybooks([playbook({ collect: [] })], ['T1071']);
  assert.ok(errors.some((error) => error.includes('"collect" must be a non-empty array')));
});

test('a playbook for an uncovered technique is rejected', () => {
  const { errors } = checkPlaybooks([playbook({ technique: 'T9999' })], ['T1071']);
  assert.ok(errors.some((error) => error.includes('T9999 is not covered')));
});
