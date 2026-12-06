#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Payload fixture gate.
 *
 *   node payloads/check.mjs            # every fixture inert, filed, and its claim true
 *   node payloads/check.mjs --verbose  # one line per fixture, with the matching rule
 *
 * Reads `payloads/xss.json` and `payloads/policy.json`, resolves the cited pins in
 * `catalogue/upstream.json`, compiles the Sigma pack in `blue/rules/sigma/`, and enforces
 * the rule in `payload-lib.mjs`: no fixture may read a
 * secret, open a channel or name a host, and its `detector` claim has to survive an actual
 * replay of the rules against it. A fixture whose payload travels in a POST body, after a
 * `#`, or only inside a client-side evaluation cannot match a request-line rule, so it
 * must carry a `blind` note instead — and that note is checked too.
 *
 * The colour packs and the blue controls are cross-checked in `teams/check.mjs` and
 * `blue/check.mjs`; this gate is only about this folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileSigma } from '../blue/sigma-lib.mjs';
import { checkPayloads } from './payload-lib.mjs';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const root = path.join(here, '..');
/** @type {string[]} */
const args = process.argv.slice(2);

/**
 * @param {string} relative
 * @returns {any}
 */
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));

/** @type {Record<string, import('../blue/sigma-lib.mjs').Rule>} */
const rules = {};
const ruleDir = path.join(root, 'blue/rules/sigma');
for (const file of fs.readdirSync(ruleDir).filter((name) => name.endsWith('.yml')).sort()) {
  rules[path.basename(file, '.yml')] = compileSigma(fs.readFileSync(path.join(ruleDir, file), 'utf8'));
}

const pack = readJson('payloads/xss.json');
const policy = readJson('payloads/policy.json');
// A pinned source is cited by name only; the URL and licence come from the one copy in
// catalogue/upstream.json, which the catalogue gate checks in the other direction.
const upstream = readJson('catalogue/upstream.json');
const { errors, stats } = checkPayloads({ pack, policy, rules, upstream });

for (const error of errors) console.error(`error ${error}`);

if (args.includes('--verbose')) {
  for (const fixture of pack.fixtures) {
    const claim = fixture.detector ?? 'blind';
    console.log(`  ${fixture.transport.padEnd(8)} ${fixture.id}  ${claim}`);
  }
}

const classes = Object.keys(stats.byClass).length;
const notOnTheWire = stats.fixtures - (stats.byTransport.query ?? 0);
console.log(
  `${stats.fixtures} fixtures in ${classes} classes; ${stats.byTransport.query ?? 0} travel in a request line, ` +
    `${notOnTheWire} never do (body, #fragment, client-side)`
);
console.log(
  `detection: ${stats.matched} matched by the Sigma pack (${stats.both} cleartext and encoded, ` +
    `${stats.cleartextOnly} cleartext only, ${stats.encodedOnly} only after URL decoding), ${stats.blind} blind with a stated reason`
);
console.log(
  `inert: ${stats.bans} banned patterns, longest fixture ${stats.longest} characters, ` +
    `${stats.sources} sources cited — nothing reads storage, opens a channel or names a host`
);
console.log(errors.length ? `${errors.length} error(s)` : 'every fixture is inert, filed correctly and its claim holds');

process.exit(errors.length ? 1 : 0);
