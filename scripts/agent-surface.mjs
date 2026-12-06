#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Agent-surface audit.
 *
 *   node scripts/agent-surface.mjs
 *   node scripts/agent-surface.mjs --json
 *   node scripts/agent-surface.mjs --path=.claude
 *
 * Walks the files an agent harness loads — AGENTS.md, CLAUDE.md, skills, agent
 * definitions, hooks, MCP and tool settings — and fails on credentials, instructions that
 * try to override the agent, piped installs, permission bypass switches and tool grants
 * wider than the role. The rules live in agent-surface-lib.mjs so they can be unit tested.
 *
 * Offline, no dependencies. A clean run means the files match the rules, not that an agent
 * is safe. See docs/agent-surface.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAgentSurface } from './agent-surface-lib.mjs';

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
const asJson = args.includes('--json');
/** @type {string} */
const scope = flag('path');

/** Single files that a harness reads directly. */
const SURFACE_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  '.cursorrules',
  '.github/copilot-instructions.md',
];

/** Directories that hold agent configuration, skills or MCP servers. */
const SURFACE_DIRS = ['.agents', '.claude', '.codex', '.cursor', '.opencode', '.continue'];

/** @type {Set<string>} */
const EXTENSIONS = new Set(['.md', '.mdx', '.json', '.jsonc', '.yaml', '.yml', '.toml', '.sh']);

/** @type {Set<string>} */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', 'results']);

/**
 * @param {string} directory absolute path
 * @param {string[]} out collected absolute paths
 */
const walk = (directory, out) => {
  /** @type {fs.Dirent[]} */
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.git')) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, out);
    } else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
};

/** @type {string[]} */
const targets = [];
const bases = scope ? [path.resolve(root, scope)] : [root];

for (const base of bases) {
  for (const file of SURFACE_FILES) {
    const full = path.join(base, file);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) targets.push(full);
  }
  for (const directory of SURFACE_DIRS) {
    const full = path.join(base, directory);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) walk(full, targets);
  }
}

/** @type {{ path: string, text: string }[]} */
const files = [...new Set(targets)].sort().map((full) => ({
  path: path.relative(root, full).split(path.sep).join('/'),
  text: fs.readFileSync(full, 'utf8'),
}));

const { findings, stats } = scanAgentSurface(files);

if (asJson) {
  console.log(JSON.stringify({ stats, findings }, null, 2));
} else {
  for (const finding of findings) {
    const where = `${finding.path}:${finding.line}`;
    const sample = finding.sample ? `  ${finding.sample}` : '';
    console.log(`${finding.level} ${where} ${finding.id} ${finding.message}${sample}`);
  }
}

console.log(
  `${stats.files} file(s), ${stats.rules} rules, ${stats.errors} error(s), ${stats.warnings} warning(s)`
);
console.log(stats.errors ? 'agent surface needs fixing' : 'agent surface ok');

process.exit(stats.errors ? 1 : 0);
