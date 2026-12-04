#!/usr/bin/env node
/**
 * Keep the two licences of this repository, and the names used for them, in agreement.
 *
 *   node scripts/license-check.mjs          # the gate
 *   node scripts/license-check.mjs --print  # print the current LICENSE sha256, for the pin
 *
 * A split licence has three ways to go quietly wrong, and none of them fails anything else:
 * the verbatim AGPL text gets edited (then it is not AGPL any more), `package.json` names a
 * licence the files no longer grant, and a NOTICE, the corpus licence or a skill's
 * frontmatter keeps an old name after a relicence. So this gate pins the LICENSE digest —
 * the AGPL text is copied byte for byte or it is not the AGPL — reads the SPDX string from
 * `package.json`, and requires every other place that names a licence to say the same thing.
 *
 * The digest is taken over the text with CRLF folded to LF, so a Windows checkout that
 * keeps its line endings still passes; changing a single character of the licence, or a
 * line ending in the middle of a paragraph rather than at the end of the file, does not.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The code licence, as an SPDX identifier: `package.json` has to say exactly this. */
const CODE_SPDX = 'AGPL-3.0-or-later';
/** How the code licence is named in prose: the family, not the "or later" clause. */
const CODE_FAMILY = 'AGPL-3.0';
/** The corpus and documentation licence, as the skill frontmatter spells it (SPDX). */
const CORPUS_SPDX = 'CC-BY-4.0';
/** How the corpus licence is named in prose. */
const CORPUS_NAME = 'CC BY 4.0';

/**
 * sha256 of `LICENSE` with CRLF folded to LF. The pin is the whole point of the gate: the
 * GNU AGPL v3 text is verbatim (upstream allows copies, not edits), so a change here is
 * either a re-pin or a bug. Re-pin deliberately with `--print` after a real relicence.
 */
const LICENSE_SHA256 = '0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0';

/** @type {string[]} */
const errors = [];

/**
 * @param {string} relative
 * @returns {string}
 */
const read = (relative) => fs.readFileSync(path.resolve(root, relative), 'utf8');

/**
 * @param {string} text
 * @returns {string}
 */
const digest = (text) => crypto.createHash('sha256').update(text.replace(/\r\n/g, '\n'), 'utf8').digest('hex');

/**
 * @param {string} message
 */
const fail = (message) => errors.push(message);

const license = read('LICENSE');
const actual = digest(license);

if (process.argv.includes('--print')) {
  console.log(actual);
  process.exit(0);
}

if (actual !== LICENSE_SHA256) {
  fail(
    `LICENSE sha256 is ${actual}, not the pinned ${LICENSE_SHA256}. ` +
      'The AGPL text is copied verbatim, so restore it; if the licence really changed, re-pin with ' +
      '`node scripts/license-check.mjs --print`.'
  );
}

for (const heading of ['GNU AFFERO GENERAL PUBLIC LICENSE', 'Version 3, 19 November 2007']) {
  if (!license.includes(heading)) fail(`LICENSE no longer contains "${heading}"; it is not the GNU AGPL v3 text`);
}

/** @type {{license?: string}} */
let pkg;
try {
  pkg = JSON.parse(read('package.json'));
} catch (error) {
  fail(`package.json is not valid JSON: ${/** @type {Error} */ (error).message}`);
  pkg = {};
}

if (pkg.license !== CODE_SPDX) {
  fail(`package.json says license ${pkg.license === undefined ? '(missing)' : `"${pkg.license}"`}; expected "${CODE_SPDX}"`);
}

const corpus = read('LICENSE-CORPUS');
for (const name of [CODE_FAMILY, CORPUS_NAME]) {
  if (!corpus.includes(name)) fail(`LICENSE-CORPUS does not name ${name}; it has to grant both halves`);
}

const notice = read('NOTICE');
for (const name of [CODE_FAMILY, CORPUS_NAME]) {
  if (!notice.includes(name)) fail(`NOTICE does not name ${name}; the attribution half has to match the licence split`);
}

const skillsDir = path.resolve(root, '.agents', 'skills');
/** @type {string[]} */
const skills = fs.existsSync(skillsDir)
  ? fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `.agents/skills/${entry.name}/SKILL.md`)
      .filter((relative) => fs.existsSync(path.resolve(root, relative)))
  : [];

for (const relative of skills) {
  const text = read(relative);
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  const found = frontmatter?.[1].match(/^license:\s*(\S+)\s*$/m)?.[1];
  if (found !== CORPUS_SPDX) {
    fail(
      `${relative} says license ${found === undefined ? '(missing)' : `"${found}"`}; ` +
        `a skill file is documentation, so it is ${CORPUS_SPDX}`
    );
  }
}

if (errors.length) {
  for (const message of errors) console.error(`error ${message}`);
  process.exit(1);
}

console.log(
  `licence gate ok — LICENSE sha256 ${actual.slice(0, 12)}…, code ${CODE_SPDX}, ` +
    `corpus ${CORPUS_SPDX}, ${skills.length} skill file(s)`
);
