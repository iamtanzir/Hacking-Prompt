#!/usr/bin/env node
/**
 * Git achievement report.
 *
 *   node scripts/achievements.mjs
 *   node scripts/achievements.mjs --out=docs/achievement-report.md
 *
 * Reads the repository's own history and prints a Markdown report: headline
 * numbers, merged pull requests, work by area, standout commits and the gate
 * that verifies the tree. Nothing is inferred that git does not record; the
 * branch, commit counts and line counts all come from the log at run time.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const root = path.join(here, '..');
/** @type {string} */
const outFlag = process.argv.slice(2).find((arg) => arg.startsWith('--out=')) || '';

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

/** @type {Commit[]} */
const commits = git(['log', 'HEAD', '--date=short', '--pretty=format:%H%x1f%an%x1f%ad%x1f%s'])
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [hash, author, date, subject] = line.split(UNIT);
    return { hash, author, date, subject, added: 0, removed: 0, files: new Set() };
  });

/** @type {Map<string, Commit>} */
const byHash = new Map(commits.map((commit) => [commit.hash, commit]));

let current = /** @type {Commit | undefined} */ (undefined);
for (const line of git(['log', 'HEAD', '--numstat', '--pretty=format:@@%H']).split('\n')) {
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
const allFiles = new Set();
let added = 0;
let removed = 0;
for (const commit of commits) {
  added += commit.added;
  removed += commit.removed;
  for (const file of commit.files) allFiles.add(file);
}

/** @type {Set<string>} */
const authors = new Set(commits.map((commit) => commit.author));
const dates = commits.map((commit) => commit.date).sort();
const firstDate = dates[0] || 'unknown';
const lastDate = dates[dates.length - 1] || 'unknown';

/**
 * @param {string} file
 * @returns {string}
 */
const areaOf = (file) => (file.includes('/') ? file.split('/')[0] : '(root)');

/** @type {Map<string, {commits: Set<string>, files: Set<string>, added: number, removed: number}>} */
const areas = new Map();
for (const commit of commits) {
  for (const file of commit.files) {
    const area = areaOf(file);
    const bucket = areas.get(area) || { commits: new Set(), files: new Set(), added: 0, removed: 0 };
    bucket.commits.add(commit.hash);
    bucket.files.add(file);
    areas.set(area, bucket);
  }
}
// numstat is per commit, not per area, so a commit's lines are split evenly over
// the areas it touched; the totals add up to the headline numbers.
for (const commit of commits) {
  const touched = [...new Set([...commit.files].map(areaOf))];
  for (const area of touched) {
    const bucket = areas.get(area);
    if (!bucket) continue;
    bucket.added += Math.round(commit.added / touched.length);
    bucket.removed += Math.round(commit.removed / touched.length);
  }
}

/** @type {{number: number, subject: string, hash: string, date: string}[]} */
const pullRequests = commits
  .map((commit) => {
    const match = commit.subject.match(/\(#(\d+)\)\s*$/);
    return match
      ? { number: Number(match[1]), subject: commit.subject.replace(/\s*\(#\d+\)\s*$/, ''), hash: commit.hash, date: commit.date }
      : null;
  })
  .filter((entry) => entry !== null)
  .sort((a, b) => b.number - a.number);

/** @type {{hash: string, subject: string, files: number, added: number, removed: number}[]} */
const standouts = commits
  .map((commit) => ({
    hash: commit.hash,
    subject: commit.subject,
    files: commit.files.size,
    added: commit.added,
    removed: commit.removed
  }))
  .filter((commit) => commit.added + commit.removed > 0)
  .sort((a, b) => b.added + b.removed - (a.added + a.removed))
  .slice(0, 8);

const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
const head = git(['rev-parse', '--short', 'HEAD']).trim();

/** @param {number} value */
const n = (value) => value.toLocaleString('en-US');

/** @param {string} value */
const esc = (value) => String(value).replace(/\|/g, '\\|');

const lines = [
  '# Achievement report',
  '',
  `Generated from git for \`${branch}\` at \`${head}\`. Every number below is read from the`,
  'repository history at run time, so regenerate rather than trusting a stale copy.',
  '',
  '## Headline',
  '',
  '| Metric | Value |',
  '|---|---|',
  `| Commits | ${n(commits.length)} |`,
  `| Contributors | ${n(authors.size)} |`,
  `| History | ${firstDate} to ${lastDate} |`,
  `| Files touched | ${n(allFiles.size)} |`,
  `| Lines added | +${n(added)} |`,
  `| Lines removed | -${n(removed)} |`,
  `| Merged pull requests | ${n(pullRequests.length)} |`,
  '',
  '## Merged pull requests',
  '',
  '| PR | Title | Commit | Date |',
  '|---|---|---|---|'
];
for (const pr of pullRequests.slice(0, 25)) {
  lines.push(`| #${pr.number} | ${esc(pr.subject)} | \`${pr.hash.slice(0, 7)}\` | ${pr.date} |`);
}
if (pullRequests.length === 0) lines.push('| - | no squash-merge subjects in this history | - | - |');

lines.push('', '## Work by area', '', '| Area | Commits | Files | Lines |', '|---|---|---|---|');
const areaRows = [...areas.entries()]
  .map(([area, bucket]) => ({ area, ...bucket, churn: bucket.added + bucket.removed }))
  .sort((a, b) => b.churn - a.churn);
for (const row of areaRows.slice(0, 15)) {
  lines.push(
    `| \`${esc(row.area)}\` | ${n(row.commits.size)} | ${n(row.files.size)} | +${n(row.added)} / -${n(row.removed)} |`
  );
}

lines.push('', '## Largest commits', '', '| Commit | Change | Files | Lines |', '|---|---|---|---|');
for (const commit of standouts) {
  lines.push(
    `| \`${commit.hash.slice(0, 7)}\` | ${esc(commit.subject)} | ${commit.files} | +${n(commit.added)} / -${n(commit.removed)} |`
  );
}

lines.push(
  '',
  '## How the work is verified',
  '',
  '`./scripts/check.sh` is the gate: schema validation, coverage, the blue-team and',
  'colour-team pairing rules, both TypeScript checks, the unit tests, the scorer and',
  'the dry runs. CI runs the same job, and `main` is protected until it is green.',
  '',
  '```bash',
  './scripts/check.sh',
  'node redteam/coverage.mjs',
  'node portable/build.mjs && node portable/dist/hacking-prompt-portable/hp.mjs verify',
  '```',
  '',
  '## Reproduce this report',
  '',
  '```bash',
  'node scripts/achievements.mjs                                  # Markdown to stdout',
  'node scripts/achievements.mjs --out=docs/achievement-report.md  # write the file',
  '```',
  ''
);

const report = lines.join('\n');
if (outFlag) {
  const target = path.resolve(root, outFlag.slice('--out='.length));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, report, 'utf8');
  console.log(`wrote ${path.relative(root, target)} (${commits.length} commits, ${authors.size} contributors)`);
} else {
  process.stdout.write(report);
}
