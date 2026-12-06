// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileSigma,
  evaluateCondition,
  fieldValue,
  inCidr,
  matchField,
  matchesEvent,
  parseYaml
} from '../sigma-lib.mjs';

const rule = (detection, condition) =>
  compileSigma(
    [
      'title: Test rule',
      'id: 11111111-1111-4111-8111-111111111111',
      'logsource:',
      '  category: process_creation',
      'detection:',
      detection,
      `  condition: ${condition}`,
      'level: medium',
      'tags:',
      '  - attack.t1046',
      ''
    ].join('\n')
  );

test('the YAML subset reads nested maps, lists and block scalars', () => {
  const doc = parseYaml(
    [
      'title: A rule',
      'description: >',
      '  folded text',
      '  on two lines',
      'logsource:',
      '  category: process_creation',
      '  product: windows',
      'tags:',
      '  - attack.discovery',
      "  - 'quoted, value'",
      'detection:',
      '  selection:',
      '    Image|endswith:',
      "      - '\\\\nmap.exe'",
      '  condition: selection',
      ''
    ].join('\n')
  );
  assert.equal(doc.title, 'A rule');
  assert.equal(doc.description, 'folded text on two lines');
  assert.equal(doc.logsource.product, 'windows');
  assert.deepEqual(doc.tags, ['attack.discovery', 'quoted, value']);
  // The file keeps the doubled separators the rules are written with; the matcher folds them.
  assert.deepEqual(doc.detection.selection['Image|endswith'], ['\\\\nmap.exe']);
});

test('field lookup supports dotted names', () => {
  assert.equal(fieldValue({ ja3: { hash: 'abc' } }, 'ja3.hash'), 'abc');
  assert.equal(fieldValue({ 'ja3.hash': 'flat' }, 'ja3.hash'), 'flat');
  assert.equal(fieldValue({}, 'ja3.hash'), undefined);
});

test('string modifiers fold doubled Windows separators and case', () => {
  assert.equal(matchField({ Image: 'C:\\Windows\\nmap.exe' }, 'Image|endswith', '\\\\nmap.exe'), true);
  assert.equal(matchField({ CommandLine: 'x -javaagent:y' }, 'CommandLine|contains', '-javaagent:'), true);
  assert.equal(matchField({ Path: 'C:\\Program Files\\PKI\\a.exe' }, 'Path|startswith', 'c:\\program files\\pki\\'), true);
  assert.equal(matchField({ User: 'CORP\\Bob' }, 'User', 'corp\\bob'), true);
  assert.equal(matchField({ EventID: 4625 }, 'EventID', 4625), true);
  assert.equal(matchField({ EventID: 4624 }, 'EventID', 4625), false);
});

test('a list is an OR unless the |all modifier is used', () => {
  const event = { State: 'S0' };
  assert.equal(matchField(event, 'State', ['S0', 'REJ']), true);
  assert.equal(matchField(event, 'State|all', ['S0', 'REJ']), false);
});

test('cidr matches only addresses inside the range', () => {
  assert.equal(inCidr('192.0.2.44', '192.0.2.0/24'), true);
  assert.equal(inCidr('192.0.3.44', '192.0.2.0/24'), false);
  assert.equal(inCidr('10.0.0.53', '10.0.0.53/32'), true);
  assert.equal(inCidr('not-an-ip', '10.0.0.0/8'), false);
});

test('conditions honour not > and > or and parentheses', () => {
  const detection = {
    selection_target: { Target: 'lsass' },
    selection_rights: { Access: 'read' },
    filter_known: { Source: 'edr' }
  };
  const event = (overrides = {}) => ({ Target: 'lsass', Access: 'read', Source: 'tool', ...overrides });
  assert.equal(evaluateCondition('selection_target and selection_rights', detection, event()), true);
  assert.equal(evaluateCondition('selection_target and selection_rights and not filter_known', detection, event()), true);
  assert.equal(
    evaluateCondition('selection_target and selection_rights and not filter_known', detection, event({ Source: 'edr' })),
    false
  );
  assert.equal(
    evaluateCondition('selection_target or selection_rights and not filter_known', detection, event({ Source: 'edr', Access: 'none' })),
    true
  );
  assert.equal(evaluateCondition('(selection_target or selection_rights) and not filter_known', detection, event({ Source: 'edr' })), false);
});

test('a condition naming an unknown selection is an error, not a silent miss', () => {
  const detection = { selection: { A: 'b' } };
  assert.throws(() => evaluateCondition('selection and missing', detection, { A: 'b' }), /not a selection/);
});

test('a compiled rule exposes the technique from its tags and evaluates an event', () => {
  const compiled = rule("  selection:\n    Image|endswith: '\\\\nmap.exe'", 'selection');
  assert.deepEqual(compiled.techniques, ['T1046']);
  assert.equal(matchesEvent(compiled, { Image: 'C:\\Tools\\nmap.exe' }), true);
  assert.equal(matchesEvent(compiled, { Image: 'C:\\Tools\\curl.exe' }), false);
});

test('a rule without a condition is refused', () => {
  const text = ['title: Broken', 'detection:', '  selection:', "    A: 'b'", ''].join('\n');
  assert.throws(() => compileSigma(text), /condition/);
});
