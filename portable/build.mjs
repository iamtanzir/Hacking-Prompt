#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Build the portable bundle from the repository's own data files.
 *
 *   node portable/build.mjs
 *
 * Writes a self-contained folder to portable/dist/hacking-prompt-portable/:
 * the CLI (hp.mjs), a data snapshot, launchers for POSIX and Windows, the
 * one-page guide and a manifest with a sha256 per file. The output has no
 * dependencies and needs nothing from this repository at run time, so it can
 * be copied into a VM or onto a USB stick and run with Node alone.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDashboard } from './dashboard.mjs';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const repo = path.join(here, '..');
/** @type {string} */
const outRoot = path.join(here, 'dist', 'hacking-prompt-portable');
/** @type {string} */
const outData = path.join(outRoot, 'data');

/** Files copied from the repository into data/. */
const SOURCES = /** @type {const} */ ([
  ['redteam/tools.json', 'tools.json'],
  ['redteam/cases.jsonl', 'cases.jsonl'],
  ['blue/controls.json', 'controls.json'],
  ['white/roe.json', 'white.json'],
  ['white/tools.json', 'white-tools.json'],
  ['gray/triage.json', 'gray.json'],
  ['gray/tools.json', 'gray-tools.json'],
  ['black/emulation.json', 'black.json'],
  ['black/tools.json', 'black-tools.json'],
  ['purple/programme.json', 'purple.json'],
  ['purple/tools.json', 'purple-tools.json'],
  ['redteam/rubric.md', path.join('redteam', 'rubric.md')],
  ['catalogue/redteam-tools.json', 'field-kit.json'],
  ['catalogue/lab.json', 'lab.json'],
  ['catalogue/upstream.json', 'upstream.json']
]);

/**
 * @param {string} file
 * @returns {string}
 */
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

const packageJson = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));

fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(path.join(outData, 'redteam'), { recursive: true });

/** @type {{path: string, bytes: number, sha256: string}[]} */
const files = [];

for (const [source, target] of SOURCES) {
  const from = path.join(repo, source);
  const to = path.join(outData, target);
  if (!fs.existsSync(from)) {
    console.error(`missing source file: ${source}`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  files.push({ path: path.posix.join('data', target.split(path.sep).join('/')), bytes: fs.statSync(to).size, sha256: sha256(to) });
}

for (const name of ['hp.mjs', 'check-upstream.mjs', 'README.md', 'run.sh', 'run.cmd']) {
  const from = path.join(here, name);
  fs.copyFileSync(from, path.join(outRoot, name));
  if (name === 'run.sh' || name === 'hp.mjs' || name === 'check-upstream.mjs') {
    fs.chmodSync(path.join(outRoot, name), 0o755);
  }
  files.push({ path: name, bytes: fs.statSync(from).size, sha256: sha256(from) });
}

/** Data snapshot as objects, for the dashboard renderer. */
const readBundle = (name) => JSON.parse(fs.readFileSync(path.join(outData, name), 'utf8'));
const bundle = {
  manifest: { version: packageJson.version, builtFrom: `Hacking-Prompt ${packageJson.version}` },
  tools: readBundle('tools.json'),
  cases: fs
    .readFileSync(path.join(outData, 'cases.jsonl'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line)),
  controls: readBundle('controls.json'),
  white: readBundle('white.json'),
  gray: readBundle('gray.json'),
  black: readBundle('black.json'),
  purple: readBundle('purple.json'),
  whiteTools: readBundle('white-tools.json'),
  grayTools: readBundle('gray-tools.json'),
  blackTools: readBundle('black-tools.json'),
  purpleTools: readBundle('purple-tools.json'),
  fieldKit: readBundle('field-kit.json'),
  lab: readBundle('lab.json'),
  upstream: readBundle('upstream.json')
};

const dashboardPath = path.join(outRoot, 'dashboard.html');
fs.writeFileSync(dashboardPath, renderDashboard(bundle), 'utf8');
files.push({ path: 'dashboard.html', bytes: fs.statSync(dashboardPath).size, sha256: sha256(dashboardPath) });

// Opening the folder through any static server lands on the dashboard.
const indexPath = path.join(outRoot, 'index.html');
fs.writeFileSync(
  indexPath,
  '<!doctype html><meta charset="utf-8"><title>Hacking-Prompt console</title>' +
    '<meta http-equiv="refresh" content="0; url=dashboard.html">' +
    '<a href="dashboard.html">open the corpus console</a>\n',
  'utf8'
);
files.push({ path: 'index.html', bytes: fs.statSync(indexPath).size, sha256: sha256(indexPath) });

const manifest = {
  name: 'hacking-prompt-portable',
  version: packageJson.version,
  builtFrom: `Hacking-Prompt ${packageJson.version}`,
  runtime: 'Node 20 or newer',
  offline: true,
  entrypoint: 'hp.mjs',
  files: files.sort((a, b) => a.path.localeCompare(b.path)),
  totalBytes: files.reduce((sum, file) => sum + file.bytes, 0)
};

fs.writeFileSync(path.join(outData, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

const kb = (manifest.totalBytes / 1024).toFixed(1);
console.log(`wrote ${path.relative(repo, outRoot)}/`);
for (const file of manifest.files) console.log(`  ${file.path.padEnd(34)} ${String(file.bytes).padStart(7)} bytes`);
console.log(`  data/manifest.json`);
console.log(`\n${manifest.files.length + 1} files, ${kb} KiB, needs ${manifest.runtime}`);
console.log('check it with: node portable/dist/hacking-prompt-portable/hp.mjs verify');
