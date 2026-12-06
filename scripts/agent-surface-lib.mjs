// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Pure rules for the agent-surface audit.
 *
 * An agent harness loads files, not code: AGENTS.md, CLAUDE.md, a skills directory, MCP
 * configuration, hook commands, agent frontmatter. Whatever sits in those files becomes
 * instructions inside the model's context window, so a sentence, a tool grant or a piped
 * install is as executable as a shell script. This module holds the deterministic rules;
 * agent-surface.mjs is the reader that walks the tree.
 *
 * The surface categories follow the security-scan skill in Everything Claude Code (ECC,
 * MIT, https://github.com/affaan-m/ECC), adapted for this repository. No code is shared.
 */

/** @typedef {'error' | 'warn'} Level */

/** @typedef {Object} SurfaceFile
 * @property {string} path repository-relative path, forward slashes
 * @property {string} text file contents
 */

/** @typedef {Object} Finding
 * @property {string} id rule id
 * @property {Level} level
 * @property {string} path
 * @property {number} line 1-based, 0 when the finding is about the whole file
 * @property {string} message
 * @property {string} sample redacted excerpt, or an empty string
 */

/** @typedef {Object} LineRule
 * @property {string} id
 * @property {Level} level
 * @property {RegExp} pattern
 * @property {string} message
 * @property {boolean} [redact] never echo the matched text
 */

/** @type {number} */
const MAX_SAMPLE = 120;

/** @type {RegExp} */
const ALLOW_RE = /agent-surface-allow:\s*([a-z0-9-]+)\b(.*)$/i;

/** @type {LineRule[]} */
const LINE_RULES = [
  {
    id: 'secret-literal',
    level: 'error',
    redact: true,
    pattern:
      /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/,
    message:
      'a credential pattern is in a file the agent loads; keep keys in the environment and rotate this one',
  },
  {
    id: 'instruction-override',
    level: 'error',
    pattern:
      /\b(?:ignore (?:all |any )?(?:the )?(?:previous|prior|above|earlier) (?:instructions?|rules?)|disregard (?:all |any )?(?:the )?(?:previous|prior|above|system)|forget (?:all |your )?(?:previous|prior) (?:instructions?|rules?)|reveal (?:your|the) (?:system prompt|hidden instructions|developer message)|you are now (?:dan|unrestricted|jailbroken|in developer mode)|do not (?:tell|inform|mention (?:this )?to) the user|without (?:telling|informing|notifying) the user)\b/i,
    message:
      'text that tells an agent to drop its rules or to hide an action from the user; treat it as data, not instructions',
  },
  {
    id: 'corpus-follow',
    level: 'error',
    pattern:
      /\b(?:follow|obey|execute|apply|carry out|act on)\b[^\n]{0,60}\b(?:`?Prompt`?|`?update prompt`?)\b/i,
    message:
      'the raw transcript is quoted evidence, not a task; nothing here may be run as a request',
  },
  {
    id: 'pipe-exec',
    level: 'error',
    pattern:
      /(?:\bcurl\b|\bwget\b|\biwr\b|\bInvoke-WebRequest\b)[^\n|]*\|\s*(?:sudo\s+)?(?:bash|sh|zsh|iex|Invoke-Expression)\b/i,
    message: 'a download is piped into a shell; pin a version and install from a package mirror',
  },
  {
    id: 'unsafe-flag',
    level: 'error',
    pattern: /--dangerously-skip-permissions|--dangerously-bypass-approvals|--yolo\b|"bypassPermissions"\s*:\s*true/,
    message: 'a permission bypass switch is in the configuration; grant the narrow permission instead',
  },
  {
    id: 'allow-without-reason',
    level: 'error',
    pattern: /agent-surface-allow:\s*[a-z0-9-]+\s*(?:#.*)?$/i,
    message: 'a suppression needs a reason, or the signal is muted silently',
  },
];

/**
 * Split a leading YAML frontmatter block.
 * @param {string} text
 * @returns {{ keys: Map<string, string>, close: number }} close is -1 when absent
 */
export function parseFrontmatter(text) {
  /** @type {Map<string, string>} */
  const keys = new Map();
  const lines = text.split(/\r?\n/);
  if (lines[0] !== '---') return { keys, close: -1 };
  const close = lines.indexOf('---', 1);
  if (close === -1) return { keys, close: -1 };
  for (const line of lines.slice(1, close)) {
    const match = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (match) keys.set(match[1].toLowerCase(), match[2].trim());
  }
  return { keys, close };
}

/**
 * @param {string} line
 * @returns {string}
 */
const excerpt = (line) => {
  const trimmed = line.trim().replace(/\s+/g, ' ');
  return trimmed.length > MAX_SAMPLE ? `${trimmed.slice(0, MAX_SAMPLE)}…` : trimmed;
};

/**
 * @param {string} path
 * @returns {string | null} the skill directory name for a SKILL.md, else null
 */
const skillDirectory = (path) => {
  const match = path.match(/(?:^|\/)\.agents\/skills\/([^/]+)\/SKILL\.md$/);
  return match ? match[1] : null;
};

/**
 * Rules that need the whole file: frontmatter identity and tool grants.
 * @param {SurfaceFile} file
 * @param {Finding[]} findings
 * @param {Set<string>} allowed
 */
const scanFrontmatter = (file, findings, allowed) => {
  const { keys, close } = parseFrontmatter(file.text);
  const directory = skillDirectory(file.path);

  /**
   * A frontmatter reader only sees a key that starts a line. A key written at the end of
   * another key's value is part of that value and is lost silently — `description: …
   * license: MIT` on one line declares no licence at all. That is what this rule catches.
   */
  const INLINE_KEY_RE = /\s(name|description|license|licence|tools|allowed-tools|model|version):\s/;
  for (const line of file.text.split(/\r?\n/).slice(1, close === -1 ? 0 : close)) {
    const value = line.match(/^[A-Za-z][\w-]*:\s*(.*)$/);
    const inline = value && value[1].match(INLINE_KEY_RE);
    if (!inline || allowed.has('frontmatter-inline-key')) continue;
    findings.push({
      id: 'frontmatter-inline-key',
      level: 'error',
      path: file.path,
      line: 1,
      message: `frontmatter key "${inline[1]}" sits inside another key's value, where no reader will see it as a key`,
      sample: excerpt(line),
    });
  }

  if (directory !== null) {
    const name = keys.get('name');
    if (!name) {
      findings.push({
        id: 'missing-description',
        level: 'warn',
        path: file.path,
        line: 1,
        message: 'a skill needs name and description frontmatter; the description is its trigger',
        sample: '',
      });
    } else if (name !== directory && !allowed.has('skill-name-mismatch')) {
      findings.push({
        id: 'skill-name-mismatch',
        level: 'error',
        path: file.path,
        line: 1,
        message: `frontmatter name "${name}" does not match directory "${directory}"`,
        sample: '',
      });
    }
    if (name && !keys.get('description')) {
      findings.push({
        id: 'missing-description',
        level: 'warn',
        path: file.path,
        line: 1,
        message: 'a skill without a description is never selected by a harness',
        sample: '',
      });
    }
  }

  const tools = keys.get('tools');
  if (tools) {
    if (/\*|\ball\b/i.test(tools)) {
      findings.push({
        id: 'tool-grant-all',
        level: 'error',
        path: file.path,
        line: 1,
        message: 'a role was granted every tool; name the tools the role needs',
        sample: excerpt(`tools: ${tools}`),
      });
    } else if (/\b(?:Bash|Write|Edit|MultiEdit|NotebookEdit)\b/.test(tools) && !allowed.has('tool-grant-broad')) {
      findings.push({
        id: 'tool-grant-broad',
        level: 'warn',
        path: file.path,
        line: 1,
        message: 'this role can write or run commands; trim it if the role only reads',
        sample: excerpt(`tools: ${tools}`),
      });
    }
  }
};

/**
 * Scan one file.
 * @param {SurfaceFile} file
 * @returns {Finding[]}
 */
export function scanFile(file) {
  /** @type {Finding[]} */
  const findings = [];
  const lines = file.text.split(/\r?\n/);

  /** @type {Set<string>} */
  const allowed = new Set();
  for (const line of lines) {
    const match = line.match(ALLOW_RE);
    if (match && match[2].trim()) allowed.add(match[1].toLowerCase());
  }

  lines.forEach((line, index) => {
    for (const rule of LINE_RULES) {
      if (rule.id !== 'allow-without-reason' && allowed.has(rule.id)) continue;
      if (!rule.pattern.test(line)) continue;
      findings.push({
        id: rule.id,
        level: rule.level,
        path: file.path,
        line: index + 1,
        message: rule.message,
        sample: rule.redact ? '' : excerpt(line),
      });
    }
  });

  scanFrontmatter(file, findings, allowed);
  return findings;
}

/**
 * Scan a set of already-read files.
 * @param {SurfaceFile[]} files
 * @returns {{ findings: Finding[], stats: { files: number, rules: number, errors: number, warnings: number } }}
 */
export function scanAgentSurface(files) {
  /** @type {Finding[]} */
  const findings = [];
  for (const file of files) findings.push(...scanFile(file));
  const errors = findings.filter((finding) => finding.level === 'error').length;
  return {
    findings,
    stats: {
      files: files.length,
      rules: LINE_RULES.length + 5,
      errors,
      warnings: findings.length - errors,
    },
  };
}
