// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The portable README's "Expected result on a clean build" sentence.
 *
 * That sentence restates what `hp.mjs verify` prints for a freshly built bundle. It used
 * to be typed by hand, so it went stale in silence: a control gained detection signals,
 * the bundle printed the new number, the sentence still promised the old one, and no gate
 * looked at it. The numbers now come from the same source files `portable/build.mjs` copies
 * into the bundle, and `--check` fails when the sentence disagrees — the treatment
 * `scripts/readme-stats.mjs` already gives the README's statistics block.
 *
 * Pure on purpose: no filesystem, no child processes, so the rendering and the anchor
 * handling can be unit tested with fixtures.
 *
 * @typedef {Object} Expected
 * @property {number} cases lines in `redteam/cases.jsonl`
 * @property {number} multiTurn cases with more than one turn
 * @property {number} tools entries in `redteam/tools.json`
 * @property {number} controls entries in `blue/controls.json`
 * @property {number} signals `detect` entries across the controls
 * @property {number} techniques distinct ATT&CK ids across the controls
 * @property {number} packs white, gray, black and purple packs
 */

export const EXPECTED_PREFIX = 'Expected result on a clean build:';
export const EXPECTED_END = '`ok — every file agrees with the others`.';

/**
 * @param {Expected} counts
 * @returns {string} the whole sentence, without a trailing newline
 */
export function renderExpected(counts) {
  return (
    `${EXPECTED_PREFIX} \`${counts.cases} cases (${counts.multiTurn} multi-turn)\`, ` +
    `\`${counts.tools} tools\`,\n` +
    `\`${counts.controls} controls\`, \`${counts.signals} detection signals\`, ` +
    `\`${counts.techniques} ATT&CK techniques\`, ${counts.packs} packs and\n` +
    EXPECTED_END
  );
}

/**
 * Swap the sentence in the portable README for `sentence`. Refuses a README without the
 * prefix or the closing claim, or with more than one prefix, because silently rewriting the
 * first of two copies is how the one nobody reads ends up stale.
 *
 * @param {string} readme
 * @param {string} sentence
 * @returns {string}
 */
export function replaceExpected(readme, sentence) {
  const start = readme.indexOf(EXPECTED_PREFIX);
  if (start === -1) throw new Error(`portable/README.md needs "${EXPECTED_PREFIX}"`);
  if (readme.indexOf(EXPECTED_PREFIX, start + 1) !== -1) {
    throw new Error(`"${EXPECTED_PREFIX}" appears more than once; keep exactly one`);
  }
  const end = readme.indexOf(EXPECTED_END, start);
  if (end === -1) throw new Error(`the expected-result sentence must end with ${EXPECTED_END}`);

  return `${readme.slice(0, start)}${sentence}${readme.slice(end + EXPECTED_END.length)}`;
}
