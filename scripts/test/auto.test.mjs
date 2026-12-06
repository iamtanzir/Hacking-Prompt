// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, capabilityOf, classifyPlatform, PLATFORM_SUPPORT } from '../auto-lib.mjs';

test('the five supported hosts and the fallback are classified', () => {
  assert.equal(classifyPlatform('linux', {}), 'linux');
  assert.equal(classifyPlatform('darwin', {}), 'macos');
  assert.equal(classifyPlatform('win32', {}), 'windows');
  assert.equal(classifyPlatform('linux', { TERMUX_VERSION: '0.118' }), 'android');
  assert.equal(classifyPlatform('android', {}), 'android');
  assert.equal(classifyPlatform('aix', {}), 'unknown');
});

test('the platform table is honest about what does not run', () => {
  assert.equal(capabilityOf('windows').gates, 'yes');
  assert.equal(capabilityOf('android').docker, 'no');
  assert.equal(capabilityOf('android').gates, 'yes');
  assert.equal(capabilityOf('webos').gates, 'no');
  assert.equal(capabilityOf('webos').agentZero, 'no');
  assert.equal(capabilityOf('webos').portable.startsWith('partial'), true);
  assert.equal(capabilityOf('nonsense').label, 'Unknown');
  for (const entry of Object.values(PLATFORM_SUPPORT)) {
    assert.ok(entry.notes.length > 20, 'every host explains itself');
  }
});

test('the check plan runs the gates CI runs, and the lab without a model', () => {
  const plan = buildPlan('check');
  const titles = plan.map((step) => step.title);
  for (const title of [
    'validate cases',
    'blue replay',
    'blue readiness gate',
    'catalogue gate',
    'colour-team packs',
    'payload fixtures',
    'unit tests',
    'agent surface',
    'android classification path',
    'evaluation adapters',
    'lab pipeline (stub model)'
  ]) {
    assert.ok(titles.includes(title), `${title} is in the check plan`);
  }
  const lab = plan.find((step) => step.title === 'lab pipeline (stub model)');
  assert.ok(lab?.args?.includes('--stub'));
  assert.ok(lab?.args?.includes('{tmp}/lab'), 'the lab writes outside the tree');
});

test('every step is either a node script or the local typecheck', () => {
  for (const step of buildPlan('check')) {
    if (step.kind === 'tsc') {
      assert.ok(step.project?.startsWith('tsconfig'));
      continue;
    }
    assert.ok(step.args && step.args.length > 0, `${step.title} has arguments`);
    assert.ok(
      step.args[0].endsWith('.mjs') || step.args[0] === '--test',
      `${step.title} starts with a node entry point, found ${step.args[0]}`
    );
  }
});

test('red and blue are subsets of the full plan, not a second list', () => {
  const check = new Set(buildPlan('check').map((step) => step.title));
  const red = buildPlan('red').map((step) => step.title);
  const blue = buildPlan('blue').map((step) => step.title);
  assert.ok(red.length > 0 && blue.length > 0);
  for (const title of [...red, ...blue]) assert.ok(check.has(title), `${title} is also in check`);
  assert.ok(blue.includes('blue replay'));
  assert.ok(!blue.includes('score bundled samples'), 'blue does not run the red scorer');
  assert.ok(red.includes('score bundled samples'));
});

test('lab passes flags through, and --model drops the stub', () => {
  const real = buildPlan('lab', { extra: ['--model', 'llama3.2', '--limit', '3'] });
  assert.equal(real.length, 1);
  assert.deepEqual(real[0].args, ['lab/pipeline.mjs', '--model', 'llama3.2', '--limit', '3']);
  assert.ok(!real[0].args?.includes('--stub'));

  const stub = buildPlan('lab');
  assert.ok(stub[0].args?.includes('--stub'));
});

test('unknown commands produce no plan instead of doing something', () => {
  assert.deepEqual(buildPlan('rm-rf'), []);
});
