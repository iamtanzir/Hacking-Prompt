#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Optional upstream check: are the projects in the field kit still reachable?
 *
 *   node check-upstream.mjs           report only, always exits 0
 *   node check-upstream.mjs --strict  exits 1 if any primary URL is unreachable
 *
 * This is the only script in the bundle that touches the network, and it is
 * never run by hp.mjs. Nothing in the corpus depends on the result: the data
 * snapshot is already on disk, so a deleted upstream only breaks a link.
 * When a primary URL fails, the pinned commit and the archive URL recorded in
 * data/upstream.json are the fallback.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {boolean} */
const strict = process.argv.includes('--strict');

/**
 * @param {string} url
 * @returns {Promise<{ok: boolean, status: number | string}>}
 */
async function probe(url) {
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'user-agent': 'hacking-prompt-portable/upstream-check' },
      signal: AbortSignal.timeout(15000)
    });
    return { ok: response.ok, status: response.status };
  } catch (err) {
    const message = /** @type {Error} */ (err).name === 'TimeoutError' ? 'timeout' : 'unreachable';
    return { ok: false, status: message };
  }
}

const upstream = JSON.parse(fs.readFileSync(path.join(here, 'data', 'upstream.json'), 'utf8'));

console.log(`upstream check, pinned ${upstream.retrieved}`);
console.log('name                   primary            archive');
let failures = 0;

for (const repo of upstream.repos) {
  const primary = await probe(repo.url);
  const archive = primary.ok ? { status: 'not needed' } : await probe(repo.archive);
  if (!primary.ok) failures += 1;
  const label = repo.name.padEnd(22);
  const primaryText = `${primary.ok ? 'ok' : 'FAIL'} ${String(primary.status)}`.padEnd(18);
  const archiveText = primary.ok ? 'not needed' : `${archive.ok ? 'ok' : 'FAIL'} ${String(archive.status)}`;
  console.log(`${label} ${primaryText} ${archiveText}  ${repo.commit.slice(0, 10)}`);
}

console.log(
  failures
    ? `\n${failures} of ${upstream.repos.length} primary link(s) unavailable — the pinned commit and archive URL still identify them, and this bundle keeps working offline.`
    : `\nall ${upstream.repos.length} primary links reachable`
);

if (strict && failures) process.exit(1);
