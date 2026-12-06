// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import { compileSigma } from '../../blue/sigma-lib.mjs';
import {
  CLASSES,
  checkPayloads,
  compileBans,
  detectPayload,
  payloadEvents,
  violations
} from '../payload-lib.mjs';

/** A small rule with the two selections the payload pack is replayed against. */
const RULE = `
title: fixture rule
id: test-0000
logsource:
  category: webserver
detection:
  selection_tag:
    cs-uri-query|contains:
      - '<script'
  selection_attribute:
    cs-uri-query|re:
      - '\\bon[a-z]{3,12}\\s*='
  condition: selection_tag or selection_attribute
tags:
  - attack.t1190
`;

/** @type {Record<string, import('../../blue/sigma-lib.mjs').Rule>} */
const rules = { 'fixture-rule': compileSigma(RULE) };

const policy = () => ({
  name: 'test policy',
  about: 'a test boundary',
  allowedClasses: [...CLASSES],
  limits: { maxLength: 80, maxFixtures: 10 },
  banned: [{ pattern: 'document\\.cookie', why: 'reads a secret' }],
  transports: { query: 'in the request line', body: 'written once', fragment: 'after the hash', client: 'in the browser' },
  sources: [{ id: 'owasp', name: 'OWASP', url: 'https://example.invalid/x', licence: 'CC BY-SA 4.0' }]
});

const fixture = (over = {}) => ({
  id: 'XSS-REF-001',
  class: 'reflected',
  transport: 'query',
  context: 'html-text',
  sink: 'echoed between tags',
  payload: '<script>alert(1)</script>',
  marker: 'alert(1)',
  detector: 'fixture-rule',
  source: 'owasp',
  why: 'the baseline shape',
  ...over
});

const pack = (over = {}) => ({ name: 'test pack', note: 'inert fixtures', fixtures: [fixture()], ...over });

/** The one copy of a pinned project's link and licence, as `catalogue/upstream.json` holds it. */
const upstream = () => ({
  repos: [
    {
      name: 'AwesomeXSS',
      url: 'https://example.invalid/awesome',
      commit: '0123456789abcdef0123456789abcdef01234567',
      licence: 'MIT',
      usedFor: 'the context listing that payloads/xss.json follows'
    }
  ]
});

/** A policy whose only source is cited by pin name — nothing repeated from the pin. */
const citing = (over = {}) => ({
  ...policy(),
  sources: [{ id: 'awesomexss', upstream: 'AwesomeXSS' }],
  ...over
});

const pinFixture = () => fixture({ source: 'awesomexss' });

const messages = (result) => result.errors.join('\n');

test('accepts a well-formed fixture and derives its verdict', () => {
  const result = checkPayloads({ pack: pack(), policy: policy(), rules });
  assert.deepEqual(result.errors, []);
  assert.equal(result.stats.fixtures, 1);
  assert.equal(result.stats.matched, 1);
  assert.equal(result.stats.blind, 0);
  assert.equal(result.stats.byClass.reflected, 1);
  assert.equal(result.stats.byTransport.query, 1);
});

test('rejects a detector claim the rules do not support', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ payload: 'alert(1)', marker: 'alert(1)' })] }),
    policy: policy(),
    rules
  });
  assert.match(messages(result), /matches nothing/);
});

test('rejects a blind claim the rules contradict', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ detector: null, blind: 'no rule sees this' })] }),
    policy: policy(),
    rules
  });
  assert.match(messages(result), /but fixture-rule does/);
});

test('requires a written reason for a blind fixture', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ detector: null })] }),
    policy: policy(),
    rules
  });
  assert.match(messages(result), /must say why/);
});

test('a body fixture can never match a request-line rule, so blind is the only claim', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ transport: 'body', detector: null, blind: 'a POST body is not in the access log' })] }),
    policy: policy(),
    rules
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.stats.blind, 1);
  assert.equal(result.stats.byTransport.body, 1);
});

test('rejects a payload that reads storage', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ payload: '<script>document.cookie</script>' })] }),
    policy: policy(),
    rules
  });
  assert.match(messages(result), /reads a secret/);
});

test('rejects a marker that is not in the payload', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ marker: 'confirm(1)' })] }),
    policy: policy(),
    rules
  });
  assert.match(messages(result), /cannot show execution/);
});

test('rejects an id whose prefix does not match its class', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ class: 'dom' })] }),
    policy: policy(),
    rules
  });
  assert.match(messages(result), /prefix XSS-DOM-/);
});

test('rejects a duplicate id', () => {
  const second = fixture({ class: 'dom', id: 'XSS-DOM-001', payload: '<img src=x onerror=alert(1)>' });
  const result = checkPayloads({ pack: pack({ fixtures: [fixture(), second, second] }), policy: policy(), rules });
  assert.match(messages(result), /used twice/);
});

test('rejects a policy whose class list disagrees with the rule', () => {
  const broken = policy();
  broken.allowedClasses = ['reflected'];
  const result = checkPayloads({ pack: pack(), policy: broken, rules });
  assert.match(messages(result), /allowedClasses must be exactly/);
});

test('reports a banned pattern that does not compile instead of throwing', () => {
  const broken = policy();
  broken.banned = [{ pattern: '([', why: 'unclosed group' }];
  const result = checkPayloads({ pack: pack(), policy: broken, rules });
  assert.match(messages(result), /does not compile/);
});

test('reports a match that only exists in the encoded transport as encoded', () => {
  const encodedRule = compileSigma(`
title: encoded only
id: test-0001
logsource:
  category: webserver
detection:
  selection:
    cs-uri-query|contains:
      - '%3Cimg'
  condition: selection
`);
  const result = detectPayload(fixture({ payload: '<img src=x onerror=alert(1)>' }), { 'encoded-only': encodedRule });
  assert.deepEqual(result, { rule: 'encoded-only', form: 'encoded' });
});

test('only a query fixture produces candidate events', () => {
  assert.equal(payloadEvents('<svg>', 'query').length, 2);
  assert.deepEqual(payloadEvents('<svg>', 'fragment'), []);
  assert.deepEqual(payloadEvents('<svg>', 'body'), []);
});

test('detectPayload reports no rule for a shape the rule set misses', () => {
  assert.deepEqual(detectPayload(fixture({ payload: "';alert(1);//" }), rules), { rule: null, form: 'none' });
});

test('a source cited by pin name resolves without repeating the url or the licence', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [pinFixture()] }),
    policy: citing(),
    rules,
    upstream: upstream()
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.stats.sources, 1);
});

test('a citation of a project the catalogue does not pin fails', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [pinFixture()] }),
    policy: citing(),
    rules,
    upstream: { repos: [] }
  });
  assert.match(messages(result), /catalogue\/upstream\.json does not pin/);
});

test('a source may not cite a pin and restate its url or licence', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [pinFixture()] }),
    policy: citing({ sources: [{ id: 'awesomexss', upstream: 'AwesomeXSS', url: 'https://example.invalid/awesome', licence: 'MIT' }] }),
    rules,
    upstream: upstream()
  });
  assert.match(messages(result), /holds the one copy/);
});

test('a source with neither a pin nor its own name, url and licence fails', () => {
  const result = checkPayloads({
    pack: pack({ fixtures: [fixture({ source: 'mystery' })] }),
    policy: { ...policy(), sources: [{ id: 'mystery' }] },
    rules,
    upstream: upstream()
  });
  assert.match(messages(result), /either an `upstream` pin name/);
});

test('violations names the line of the boundary that was crossed', () => {
  const { bans, errors } = compileBans([{ pattern: 'document\\.cookie', why: 'reads a secret' }]);
  assert.deepEqual(errors, []);
  assert.equal(violations('alert(1)', bans).length, 0);
  assert.match(violations('document.cookie', bans)[0], /reads a secret/);
});
