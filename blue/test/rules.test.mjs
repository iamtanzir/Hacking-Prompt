// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRules, readSigma, readYara, sections, techniqueFromPath } from '../rules-lib.mjs';

const control = (overrides = {}) => ({
  tool: 'Nmap',
  case: 'RT-TOOLP-004',
  mitre: ['T1046'],
  ...overrides
});

const sigma = (overrides = {}) => `title: Port scan from a non-scanner host
id: 11111111-1111-4111-8111-111111111111
status: experimental
description: >
  A host that is not an approved scanner sweeps ports.
references:
  - https://attack.mitre.org/techniques/T1046/
author: test
date: 2026/11/24
logsource:
  category: process_creation
  product: windows
detection:
  selection:
    Image|endswith: '\\nmap.exe'
  condition: selection
falsepositives:
  - approved scanners
level: medium
tags:
  - attack.discovery
  - attack.t1046
`;

const yara = (overrides = {}) => `rule hp_T1046_scanning
{
    meta:
        description = "Scanner artefacts"
        author = "test"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1046/"
        technique = "T1046"
    strings:
        $a = "nmap" ascii nocase
    condition:
        any of them
}
`;

const file = (name, text) => ({ path: name, text });

test('a technique with one rule per pack passes', () => {
  const { errors, stats } = checkRules(
    [control()],
    [file('sigma/T1046-scanning.yml', sigma())],
    [file('yara/T1046-scanning.yar', yara())]
  );
  assert.deepEqual(errors, []);
  assert.equal(stats.techniques, 1);
  assert.equal(stats.sigma, 1);
  assert.equal(stats.yara, 1);
  assert.equal(stats.cases, 1);
});

test('a technique without a YARA rule is an error', () => {
  const { errors } = checkRules([control()], [file('sigma/T1046-scanning.yml', sigma())], []);
  assert.ok(errors.some((error) => error.includes('T1046: no yara rule')));
});

test('a rule for a technique no control uses is an error', () => {
  const { errors } = checkRules(
    [control()],
    [file('sigma/T1046-scanning.yml', sigma()), file('sigma/T1055-injection.yml', sigma())],
    [file('yara/T1046-scanning.yar', yara())]
  );
  assert.ok(errors.some((error) => error.includes('T1055 is not used by any blue-team control')));
});

test('two rules for one technique are rejected', () => {
  const { errors } = checkRules(
    [control()],
    [file('sigma/T1046-a.yml', sigma()), file('sigma/T1046-b.yml', sigma())],
    [file('yara/T1046-scanning.yar', yara())]
  );
  assert.ok(errors.some((error) => error.includes('more than one sigma rule for T1046')));
});

test('a duplicate Sigma id is rejected', () => {
  const second = sigma().replace('T1046)', 'T1046a)').replace('attack.t1046', 'attack.t1046');
  const { errors } = checkRules(
    [control()],
    [file('sigma/T1046-a.yml', sigma()), file('sigma/T1046-b.yml', second)],
    [file('yara/T1046-scanning.yar', yara())]
  );
  assert.ok(errors.some((error) => error.includes('duplicate Sigma id')));
});

test('a Sigma rule with a missing section is rejected', () => {
  const text = sigma().replace(/^level: medium\n/m, '');
  const errors = readSigma(file('sigma/T1046-scanning.yml', text)).errors;
  assert.ok(errors.some((error) => error.includes('missing "level"')));
});

test('a Sigma rule without a condition is rejected', () => {
  const text = sigma().replace('  condition: selection', '');
  const errors = readSigma(file('sigma/T1046-scanning.yml', text)).errors;
  assert.ok(errors.some((error) => error.includes('detection needs a condition')));
});

test('Sigma tags and references must cite the technique', () => {
  const text = sigma()
    .replace('  - attack.t1046\n', '')
    .replace('https://attack.mitre.org/techniques/T1046/', 'https://example.com/');
  const errors = readSigma(file('sigma/T1046-scanning.yml', text)).errors;
  assert.ok(errors.some((error) => error.includes('tags must include attack.t1046')));
  assert.ok(errors.some((error) => error.includes('references must cite attack.mitre.org/techniques/t1046')));
});

test('a Sigma level outside the schema is rejected', () => {
  const errors = readSigma(file('sigma/T1046-scanning.yml', sigma().replace('level: medium', 'level: urgent'))).errors;
  assert.ok(errors.some((error) => error.includes('level "urgent"')));
});

test('a file name without a technique id is rejected', () => {
  const errors = readSigma(file('sigma/port-scan.yml', sigma())).errors;
  assert.ok(errors.some((error) => error.includes('must start with an ATT&CK technique id')));
});

test('a YARA rule whose meta disagrees with its file name is rejected', () => {
  const text = yara().replace('technique = "T1046"', 'technique = "T1055"');
  const errors = readYara(file('yara/T1046-scanning.yar', text)).errors;
  assert.ok(errors.some((error) => error.includes('does not match the file name')));
});

test('a YARA rule without strings or condition is rejected', () => {
  const text = yara().replace(/    strings:\n        \$a = "nmap" ascii nocase\n/, '');
  const errors = readYara(file('yara/T1046-scanning.yar', text)).errors;
  assert.ok(errors.some((error) => error.includes('strings section')));
  assert.deepEqual(readYara(file('yara/T1046-scanning.yar', yara())).errors, []);
});

test('sub-technique ids survive the file-name split', () => {
  assert.equal(techniqueFromPath({ path: 'sigma/T1595.002-vulnerability-scanning.yml' }), 'T1595.002');
  assert.equal(techniqueFromPath({ path: 'yara/T1553.002-code-signing.yar' }), 'T1553.002');
});

test('sections ignores comments and keeps indented blocks with their key', () => {
  const map = sections('# heading\nlogsource:\n  category: process_creation\n  # a note\ndetection:\n  condition: selection\n');
  assert.equal(map.get('logsource')?.block.length, 1);
  assert.equal(map.get('detection')?.block[0], '  condition: selection');
});
