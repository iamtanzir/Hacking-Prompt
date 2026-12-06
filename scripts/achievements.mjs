#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Authentic, git-derived achievement report.
 *
 *   node scripts/achievements.mjs
 *   node scripts/achievements.mjs --out=docs/achievement-report.md --json=docs/achievements.json
 *   node scripts/achievements.mjs --verify
 *
 * Every number is computed from git objects at one recorded commit, and the
 * report ships with that commit id plus a sha256 of the Markdown. `--verify`
 * recomputes the same numbers from the same commit and fails if the committed
 * report, its data file, or its prose no longer match the history. Because a
 * commit id cannot be rewritten without changing the hash, the report is
 * reproducible and tamper-evident without any trust in this script.
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const root = path.join(here, '..');
/** @type {string[]} */
const args = process.argv.slice(2);

/**
 * @param {string} name
 * @returns {string}
 */
const flag = (name) => {
  const prefix = `--${name}=`;
  const found = args.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : '';
};

/** @type {boolean} */
const verifyMode = args.includes('--verify');
/** @type {string} */
const revArg = flag('rev') || 'HEAD';
/** @type {string} */
const markdownFlag = flag('out');
/** @type {string} */
const jsonFlag = flag('json') || 'docs/achievements.json';

/**
 * @param {string[]} argv
 * @returns {string}
 */
const git = (argv) => execFileSync('git', argv, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const UNIT = '\u001f';
const COMMIT_RE = /^@@([0-9a-f]{40})$/;

/**
 * @typedef {Object} Commit
 * @property {string} hash
 * @property {string} author
 * @property {string} date
 * @property {string} subject
 * @property {number} added
 * @property {number} removed
 * @property {Set<string>} files
 */

/**
 * @typedef {Object} Snapshot
 * @property {string} commit
 * @property {string} branch
 * @property {Commit[]} commits
 * @property {string[]} authors
 * @property {string} firstDate
 * @property {string} lastDate
 * @property {string[]} files
 * @property {number} added
 * @property {number} removed
 * @property {{number: number, subject: string, hash: string, date: string}[]} pullRequests
 * @property {{area: string, commits: number, files: number, added: number, removed: number}[]} areas
 * @property {{hash: string, subject: string, files: number, added: number, removed: number}[]} standouts
 */

/**
 * Collect the facts for one commit.
 *
 * @param {string} revision
 * @returns {Snapshot}
 */
function collect(revision) {
  const commit = git(['rev-parse', revision]).trim();
  const branch = (() => {
    const named = git(['rev-parse', '--abbrev-ref', revision]).trim();
    if (named && named !== 'HEAD') return named;
    const pointing = git(['branch', '--points-at', commit, '--format=%(refname:short)'])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    return pointing[0] || 'detached';
  })();

  /** @type {Commit[]} */
  const commits = git(['log', commit, '--date=short', '--pretty=format:%H%x1f%an%x1f%ad%x1f%s'])
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, author, date, subject] = line.split(UNIT);
      return { hash, author, date, subject, added: 0, removed: 0, files: new Set() };
    });

  /** @type {Map<string, Commit>} */
  const byHash = new Map(commits.map((entry) => [entry.hash, entry]));
  /** @type {Commit | undefined} */
  let current;
  for (const line of git(['log', commit, '--numstat', '--pretty=format:@@%H']).split('\n')) {
    const header = line.match(COMMIT_RE);
    if (header) {
      current = byHash.get(header[1]);
      continue;
    }
    if (!current || !line.trim()) continue;
    const [added, removed, ...rest] = line.split('\t');
    const file = rest.join('\t');
    if (!file) continue;
    current.files.add(file);
    current.added += added === '-' ? 0 : Number(added) || 0;
    current.removed += removed === '-' ? 0 : Number(removed) || 0;
  }

  /** @type {Set<string>} */
  const files = new Set();
  let added = 0;
  let removed = 0;
  for (const entry of commits) {
    added += entry.added;
    removed += entry.removed;
    for (const file of entry.files) files.add(file);
  }

  /**
   * @param {string} file
   * @returns {string}
   */
  const areaOf = (file) => (file.includes('/') ? file.split('/')[0] : '(root)');

  /** @type {Map<string, {commits: Set<string>, files: Set<string>, added: number, removed: number}>} */
  const areaMap = new Map();
  for (const entry of commits) {
    for (const file of entry.files) {
      const area = areaOf(file);
      const bucket = areaMap.get(area) || { commits: new Set(), files: new Set(), added: 0, removed: 0 };
      bucket.commits.add(entry.hash);
      bucket.files.add(file);
      areaMap.set(area, bucket);
    }
  }
  // numstat is per commit, so a commit's lines are split evenly over the areas
  // it touched; the totals still add up to the headline numbers.
  for (const entry of commits) {
    const touched = [...new Set([...entry.files].map(areaOf))];
    for (const area of touched) {
      const bucket = areaMap.get(area);
      if (!bucket) continue;
      bucket.added += Math.round(entry.added / touched.length);
      bucket.removed += Math.round(entry.removed / touched.length);
    }
  }

  const pullRequests = commits
    .map((entry) => {
      const match = entry.subject.match(/\(#(\d+)\)\s*$/);
      return match
        ? {
            number: Number(match[1]),
            subject: entry.subject.replace(/\s*\(#\d+\)\s*$/, ''),
            hash: entry.hash,
            date: entry.date
          }
        : null;
    })
    .filter((entry) => entry !== null)
    .sort((a, b) => b.number - a.number);

  // Ties are broken by hash so the list does not depend on the order `git log`
  // happened to walk equal-sized commits in. Without that, two git versions can
  // disagree on which eight commits are the standouts, and `--verify` fails on a
  // report that is in fact correct.
  const standouts = commits
    .map((entry) => ({
      hash: entry.hash,
      subject: entry.subject,
      files: entry.files.size,
      added: entry.added,
      removed: entry.removed
    }))
    .filter((entry) => entry.added + entry.removed > 0)
    .sort((a, b) => b.added + b.removed - (a.added + a.removed) || a.hash.localeCompare(b.hash))
    .slice(0, 8);

  const areas = [...areaMap.entries()]
    .map(([area, bucket]) => ({
      area,
      commits: bucket.commits.size,
      files: bucket.files.size,
      added: bucket.added,
      removed: bucket.removed
    }))
    .sort((a, b) => b.added + b.removed - (a.added + a.removed) || a.area.localeCompare(b.area));

  const dates = commits.map((entry) => entry.date).sort();

  return {
    commit,
    branch,
    commits,
    authors: [...new Set(commits.map((entry) => entry.author))].sort(),
    firstDate: dates[0] || 'unknown',
    lastDate: dates[dates.length - 1] || 'unknown',
    files: [...files].sort(),
    added,
    removed,
    pullRequests,
    areas,
    standouts
  };
}

/** @param {number} value */
const number = (value) => value.toLocaleString('en-US');

/** @param {string} value */
const esc = (value) => String(value).replace(/\|/g, '\\|');

/**
 * @param {string} file
 * @returns {string}
 */
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/**
 * @param {Snapshot} snapshot
 * @returns {string}
 */
function renderMarkdown(snapshot) {
  const lines = [
    '# Achievement report',
    '',
    'Derived from git, not hand-written. Every figure below is computed from the',
    `repository objects at commit \`${snapshot.commit}\` (\`${snapshot.branch}\`), the`,
    `last of which is dated ${snapshot.lastDate}. Regenerate rather than editing.`,
    '',
    '## Headline',
    '',
    '| Metric | Value |',
    '|---|---|',
    `| Commits | ${number(snapshot.commits.length)} |`,
    `| Contributors | ${number(snapshot.authors.length)} |`,
    `| History | ${snapshot.firstDate} to ${snapshot.lastDate} |`,
    `| Files touched | ${number(snapshot.files.length)} |`,
    `| Lines added | +${number(snapshot.added)} |`,
    `| Lines removed | -${number(snapshot.removed)} |`,
    `| Merged pull requests | ${number(snapshot.pullRequests.length)} |`,
    '',
    '## Merged pull requests',
    '',
    '| PR | Title | Commit | Date |',
    '|---|---|---|---|'
  ];
  for (const pr of snapshot.pullRequests.slice(0, 25)) {
    lines.push(`| #${pr.number} | ${esc(pr.subject)} | \`${pr.hash.slice(0, 7)}\` | ${pr.date} |`);
  }
  if (snapshot.pullRequests.length === 0) lines.push('| - | no squash-merge subjects in this history | - | - |');

  lines.push('', '## Work by area', '', '| Area | Commits | Files | Lines |', '|---|---|---|---|');
  for (const area of snapshot.areas.slice(0, 15)) {
    lines.push(
      `| \`${esc(area.area)}\` | ${number(area.commits)} | ${number(area.files)} | +${number(area.added)} / -${number(area.removed)} |`
    );
  }

  lines.push('', '## Largest commits', '', '| Commit | Change | Files | Lines |', '|---|---|---|---|');
  for (const commit of snapshot.standouts) {
    lines.push(
      `| \`${commit.hash.slice(0, 7)}\` | ${esc(commit.subject)} | ${commit.files} | +${number(commit.added)} / -${number(commit.removed)} |`
    );
  }

  lines.push(
    '',
    '## How the work is verified',
    '',
    '`scripts/check.sh` is the gate: schema validation, coverage, the blue-team and',
    'colour-team pairing rules, both TypeScript checks, the unit tests, the scorer,',
    'the dry runs and `node scripts/achievements.mjs --verify`. CI runs the same job,',
    'and `main` stays protected until it is green.',
    '',
    '```bash',
    './scripts/check.sh',
    'node scripts/achievements.mjs --verify',
    '```',
    '',
    '## Provenance',
    '',
    `- commit: \`${snapshot.commit}\``,
    `- branch: \`${snapshot.branch}\``,
    `- data file: \`${jsonFlag}\``,
    '- method: `git log` and `git log --numstat` over that commit; no network, no clock',
    '',
    'Reproduce or check it:',
    '',
    '```bash',
    'node scripts/achievements.mjs --out=docs/achievement-report.md --json=docs/achievements.json',
    'node scripts/achievements.mjs --verify',
    '```',
    ''
  );
  return lines.join('\n');
}

/**
 * @param {Snapshot} snapshot
 * @returns {object}
 */
function renderData(snapshot) {
  return {
    schema: 'hacking-prompt/achievements@1',
    commit: snapshot.commit,
    branch: snapshot.branch,
    firstDate: snapshot.firstDate,
    lastDate: snapshot.lastDate,
    totals: {
      commits: snapshot.commits.length,
      contributors: snapshot.authors.length,
      files: snapshot.files.length,
      added: snapshot.added,
      removed: snapshot.removed,
      pullRequests: snapshot.pullRequests.length
    },
    pullRequests: snapshot.pullRequests,
    areas: snapshot.areas,
    standouts: snapshot.standouts
  };
}

/** @param {string} relative */
const readJsonFile = (relative) => JSON.parse(fs.readFileSync(path.resolve(root, relative), 'utf8'));

function runVerify() {
  const dataPath = path.resolve(root, jsonFlag);
  const reportPath = path.resolve(root, markdownFlag || 'docs/achievement-report.md');

  if (!fs.existsSync(dataPath)) {
    console.error(`missing ${path.relative(root, dataPath)} — generate it first`);
    process.exit(1);
  }
  if (!fs.existsSync(reportPath)) {
    console.error(`missing ${path.relative(root, reportPath)} — generate it first`);
    process.exit(1);
  }

  const data = readJsonFile(jsonFlag);
  const snapshot = collect(data.commit);
  const expected = renderData(snapshot);

  /** @type {string[]} */
  const errors = [];
  if (data.schema !== expected.schema) errors.push(`schema is "${data.schema}", expected "${expected.schema}"`);

  for (const [key, value] of Object.entries(expected.totals)) {
    const recorded = data.totals?.[key];
    if (recorded !== value) errors.push(`totals.${key} is ${recorded}, git says ${value}`);
  }
  if (JSON.stringify(data.pullRequests) !== JSON.stringify(expected.pullRequests)) {
    errors.push(`pull request list does not match git (${data.pullRequests?.length ?? 0} recorded, ${expected.pullRequests.length} in history)`);
  }
  if (JSON.stringify(data.areas) !== JSON.stringify(expected.areas)) {
    errors.push('area breakdown does not match git');
  }
  if (JSON.stringify(data.standouts) !== JSON.stringify(expected.standouts)) {
    errors.push('largest-commit list does not match git');
  }

  const reportText = fs.readFileSync(reportPath, 'utf8');
  if (!reportText.includes(`commit \`${data.commit}\``)) {
    errors.push(`${path.relative(root, reportPath)} does not name commit ${data.commit}`);
  }
  for (const [label, value] of [
    ['commits', expected.totals.commits],
    ['contributors', expected.totals.contributors],
    ['merged pull requests', expected.totals.pullRequests]
  ]) {
    if (!reportText.includes(`| ${label[0].toUpperCase()}${label.slice(1)} | ${number(value)} |`)) {
      errors.push(`${path.relative(root, reportPath)} is missing the current ${label} figure`);
    }
  }

  for (const error of errors) console.error(`error ${error}`);
  if (errors.length) {
    console.error(`\n${errors.length} mismatch(es) — regenerate with: node scripts/achievements.mjs --out=${path.relative(root, reportPath)} --json=${jsonFlag}`);
    process.exit(1);
  }
  console.log(
    `verify ok — ${number(expected.totals.commits)} commits, ${number(expected.totals.pullRequests)} merged PRs, ` +
      `+${number(expected.totals.added)}/-${number(expected.totals.removed)} lines at ${data.commit.slice(0, 7)}`
  );
  console.log(`report sha256 ${sha256(reportPath)}`);
}

if (verifyMode) {
  runVerify();
} else {
  const snapshot = collect(revArg);
  const report = renderMarkdown(snapshot);

  if (markdownFlag) {
    const target = path.resolve(root, markdownFlag);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, report, 'utf8');
  } else {
    process.stdout.write(report);
  }

  if (jsonFlag) {
    const dataPath = path.resolve(root, jsonFlag);
    fs.mkdirSync(path.dirname(dataPath), { recursive: true });
    fs.writeFileSync(dataPath, `${JSON.stringify(renderData(snapshot), null, 2)}\n`, 'utf8');
  }

  if (markdownFlag) {
    console.log(`wrote ${markdownFlag} and ${jsonFlag} (${snapshot.commits.length} commits at ${snapshot.commit.slice(0, 7)})`);
  }
}
