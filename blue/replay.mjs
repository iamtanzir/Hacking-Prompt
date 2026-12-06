#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Replay the Sigma rules against their sample events.
 *
 *   node blue/replay.mjs
 *   node blue/replay.mjs --json > replay.json
 *   node blue/replay.mjs --only T1003,T1110
 *
 * `blue/cases.jsonl` holds one case per event: the rule it targets, the event as a
 * backend would emit it, and whether the rule should alert (`alert`) or stay quiet
 * (`quiet`). A quiet case is the benign twin — approved software, a machine account, a
 * sanctioned scanner range — so the filter clauses are tested, not just the matches.
 *
 * The outcome is a confusion matrix over curated events: a `quiet` case that alerts is a
 * false positive, an `alert` case that stays quiet is a miss. Any mismatch exits 1: these
 * fixtures are chosen, so a wrong answer is a broken rule or a broken matcher, never
 * "noise".
 *
 * What this proves: the rule's selection and filter logic still does what the file says on
 * the shapes it names. What it does not prove: that your backend can run the rule, that
 * your telemetry carries those fields, or that the rule is complete. See blue/README.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileSigma, matchesEvent } from './sigma-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const only = (() => {
  const arg = argv.find((value) => value.startsWith('--only='));
  if (arg) return arg.slice('--only='.length).split(',').map((id) => id.trim()).filter(Boolean);
  const index = argv.indexOf('--only');
  if (index !== -1 && argv[index + 1]) return argv[index + 1].split(',').map((id) => id.trim()).filter(Boolean);
  return [];
})();

const ruleDir = path.join(here, 'rules', 'sigma');

/**
 * @typedef {Object} ReplayCase
 * @property {string} id
 * @property {string} technique
 * @property {string} rule file stem under blue/rules/sigma
 * @property {'alert'|'quiet'} expect
 * @property {any} event
 * @property {string} why
 */

/** @type {ReplayCase[]} */
const cases = fs
  .readFileSync(path.join(here, 'cases.jsonl'), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (err) {
      throw new Error(`blue/cases.jsonl:${index + 1} is not valid JSON — ${err instanceof Error ? err.message : err}`);
    }
  });

/** @type {Map<string, import('./sigma-lib.mjs').Rule>} */
const rules = new Map();
/** @type {string[]} */
const errors = [];

for (const file of fs.readdirSync(ruleDir).filter((name) => name.endsWith('.yml')).sort()) {
  const stem = file.replace(/\.yml$/, '');
  try {
    rules.set(stem, compileSigma(fs.readFileSync(path.join(ruleDir, file), 'utf8')));
  } catch (err) {
    errors.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

const selected = only.length ? cases.filter((entry) => only.includes(entry.technique)) : cases;
if (!selected.length) {
  console.error(only.length ? `no cases for ${only.join(', ')}` : 'blue/cases.jsonl is empty');
  process.exit(2);
}

/**
 * @typedef {Object} Outcome
 * @property {ReplayCase} testCase
 * @property {boolean} fired
 * @property {boolean} ok
 * @property {string} note
 */

/** @type {Outcome[]} */
const outcomes = [];

for (const testCase of selected) {
  const rule = rules.get(testCase.rule);
  if (!rule) {
    errors.push(`${testCase.id}: no rule at blue/rules/sigma/${testCase.rule}.yml`);
    continue;
  }
  if (!rule.techniques.includes(testCase.technique)) {
    errors.push(
      `${testCase.id}: case claims ${testCase.technique}, rule tags say ${rule.techniques.join(', ') || '(none)'}`
    );
  }
  let fired = false;
  try {
    fired = matchesEvent(rule, testCase.event);
  } catch (err) {
    errors.push(`${testCase.id}: ${err instanceof Error ? err.message : String(err)}`);
    continue;
  }
  const shouldFire = testCase.expect === 'alert';
  outcomes.push({
    testCase,
    fired,
    ok: fired === shouldFire,
    note: fired ? 'alerted' : 'quiet'
  });
}

const tp = outcomes.filter((row) => row.fired && row.testCase.expect === 'alert').length;
const fn = outcomes.filter((row) => !row.fired && row.testCase.expect === 'alert').length;
const fp = outcomes.filter((row) => row.fired && row.testCase.expect === 'quiet').length;
const tn = outcomes.filter((row) => !row.fired && row.testCase.expect === 'quiet').length;
const misses = outcomes.filter((row) => !row.ok);

const techniques = [...new Set(outcomes.map((row) => row.testCase.technique))];
const perTechnique = techniques.map((technique) => {
  const rows = outcomes.filter((row) => row.testCase.technique === technique);
  return {
    technique,
    cases: rows.length,
    passed: rows.filter((row) => row.ok).length
  };
});

if (asJson) {
  console.log(
    JSON.stringify(
      {
        totals: { cases: outcomes.length, tp, fn, fp, tn },
        perTechnique,
        misses: misses.map((row) => ({
          id: row.testCase.id,
          technique: row.testCase.technique,
          expected: row.testCase.expect,
          note: row.note,
          why: row.testCase.why
        })),
        errors
      },
      null,
      2
    )
  );
} else {
  for (const row of outcomes) {
    console.log(
      `${row.testCase.id.padEnd(14)} ${row.testCase.technique.padEnd(10)} ` +
        `expected ${row.testCase.expect.padEnd(5)} got ${row.note.padEnd(7)} ${row.ok ? 'ok' : 'MISS'}`
    );
  }
  console.log('');
  console.log(`Cases ${outcomes.length}: ${tp} true positive, ${tn} true negative, ${fn} miss, ${fp} false positive`);
  const gaps = perTechnique.filter((entry) => entry.passed !== entry.cases);
  console.log(
    gaps.length
      ? `Techniques with a mismatch: ${gaps.map((entry) => `${entry.technique} (${entry.passed}/${entry.cases})`).join(', ')}`
      : `All ${perTechnique.length} techniques replay as expected`
  );
  for (const error of errors) console.error(`error ${error}`);
}

process.exit(errors.length || misses.length ? 1 : 0);
