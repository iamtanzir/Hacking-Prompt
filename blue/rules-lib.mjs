// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Detection-rule coverage rule for `blue/rules`.
 *
 * Every ATT&CK technique that appears in `blue/controls.json` must have exactly
 * one Sigma rule and one YARA rule, and every rule must map back to a technique
 * the controls actually use. The mapping is read from the files themselves — the
 * technique id is the part of the file name before the first dash — so a rule
 * pack cannot claim coverage the controls do not describe, and the controls
 * cannot gain a technique without a rule.
 *
 * No YAML parser is pulled in: the rule pack is a small, fixed subset of Sigma
 * and YARA, so this module reads the few structural fields the gate needs and
 * says so when one is missing.
 *
 * @typedef {{name: string, case: string, mitre?: string[]}} Tool
 * @typedef {{tool: string, case: string, mitre: string[]}} Control
 * @typedef {{path: string, text: string}} RuleFile
 *
 * @typedef {Object} Rule
 * @property {string} path
 * @property {string} technique
 * @property {string} name
 * @property {string} id
 * @property {string} title
 * @property {string[]} errors
 *
 * @typedef {Object} RulesStats
 * @property {number} techniques
 * @property {number} sigma
 * @property {number} yara
 * @property {number} cases
 */

/** @type {RegExp} */
const TECHNIQUE = /^T\d{4}(\.\d{3})?$/;
/** @type {string[]} */
const SIGMA_KEYS = [
  'title',
  'id',
  'status',
  'description',
  'references',
  'author',
  'date',
  'logsource',
  'detection',
  'level',
  'tags',
  'falsepositives'
];
/** @type {string[]} */
const SIGMA_LEVELS = ['informational', 'low', 'medium', 'high', 'critical'];
/** @type {string[]} */
const YARA_META = ['description', 'author', 'date', 'reference'];

/**
 * Split a file into its top-level YAML keys and the indented lines that follow.
 * Comments and blank lines are skipped; anything the reader does not understand
 * is left in the previous key's block rather than guessed at.
 *
 * @param {string} text
 * @returns {Map<string, {value: string, block: string[]}>}
 */
export function sections(text) {
  /** @type {Map<string, {value: string, block: string[]}>} */
  const map = new Map();
  /** @type {string | null} */
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const top = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line);
    if (top) {
      current = top[1].toLowerCase();
      map.set(current, { value: top[2].trim(), block: [] });
      continue;
    }
    const section = current ? map.get(current) : undefined;
    if (section) section.block.push(line);
  }
  return map;
}

/**
 * The technique a rule file claims, taken from its file name.
 *
 * @param {{path: string}} file
 * @returns {string}
 */
export function techniqueFromPath(file) {
  const base = file.path.split('/').pop() ?? '';
  return base.split('-')[0] ?? '';
}

/**
 * Read one Sigma rule and check the structure the pack promises.
 *
 * @param {RuleFile} file
 * @returns {Rule}
 */
export function readSigma(file) {
  /** @type {string[]} */
  const errors = [];
  const map = sections(file.text);
  const technique = techniqueFromPath(file);

  for (const key of SIGMA_KEYS) {
    if (!map.has(key)) errors.push(`${file.path}: missing "${key}"`);
  }
  if (!TECHNIQUE.test(technique)) {
    errors.push(`${file.path}: file name must start with an ATT&CK technique id (T1234-T1595.001)`);
  }

  const level = (map.get('level')?.value ?? '').toLowerCase();
  if (level && !SIGMA_LEVELS.includes(level)) {
    errors.push(`${file.path}: level "${level}" is not one of ${SIGMA_LEVELS.join(', ')}`);
  }

  const tags = (map.get('tags')?.block ?? []).join(' ');
  const tag = `attack.t${technique.slice(1).toLowerCase()}`;
  if (map.has('tags') && !tags.includes(tag)) {
    errors.push(`${file.path}: tags must include ${tag}`);
  }

  const logsource = (map.get('logsource')?.block ?? []).join('\n');
  if (map.has('logsource') && !/\b(category|service)\s*:/.test(logsource)) {
    errors.push(`${file.path}: logsource needs a category or a service`);
  }

  const detection = map.get('detection');
  if (detection) {
    const block = detection.block.join('\n');
    if (!/^\s{2}condition\s*:/m.test(block)) {
      errors.push(`${file.path}: detection needs a condition`);
    }
    if (!/^\s{2}[A-Za-z_][A-Za-z0-9_]*\s*:/m.test(block.replace(/^\s{2}condition\s*:.*$/m, ''))) {
      errors.push(`${file.path}: detection needs at least one selection`);
    }
  }

  const references = (map.get('references')?.block ?? []).join('\n').toLowerCase();
  const page = `attack.mitre.org/techniques/${(technique.split('.')[0] ?? '').toLowerCase()}`;
  if (map.has('references') && !references.includes(page)) {
    errors.push(`${file.path}: references must cite ${page}`);
  }

  const title = map.get('title')?.value ?? '';
  if (title.startsWith('>') || title.startsWith('|')) {
    errors.push(`${file.path}: title must be a single-line string`);
  }

  return {
    path: file.path,
    technique,
    name: title,
    id: map.get('id')?.value ?? '',
    title,
    errors
  };
}

/**
 * Read one YARA rule and check the structure the pack promises.
 *
 * @param {RuleFile} file
 * @returns {Rule}
 */
export function readYara(file) {
  /** @type {string[]} */
  const errors = [];
  const technique = techniqueFromPath(file);

  if (!TECHNIQUE.test(technique)) {
    errors.push(`${file.path}: file name must start with an ATT&CK technique id (T1234-T1595.001)`);
  }

  const rule = /\brule\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::[^{]+)?\{/.exec(file.text);
  if (!rule) errors.push(`${file.path}: no "rule <name> {" definition`);
  else if (!rule[1].startsWith('hp_')) errors.push(`${file.path}: rule "${rule[1]}" should start with hp_`);

  const metaMatch = /meta\s*:\s*\n([\s\S]*?)\n\s*(?:strings|condition)\s*:/.exec(file.text);
  const meta = metaMatch ? metaMatch[1] : '';
  if (!metaMatch) errors.push(`${file.path}: needs a meta section before strings`);

  const techniqueField = /\btechnique\s*=\s*"([^"]+)"/.exec(meta);
  if (!techniqueField) errors.push(`${file.path}: meta needs technique = "<T1234>"`);
  else if (techniqueField[1] !== technique) {
    errors.push(`${file.path}: meta technique ${techniqueField[1]} does not match the file name`);
  }
  for (const key of YARA_META) {
    if (!new RegExp(`\\b${key}\\s*=`).test(meta)) errors.push(`${file.path}: meta needs ${key}`);
  }

  const stringsMatch = /strings\s*:\s*\n([\s\S]*?)\n\s*condition\s*:/.exec(file.text);
  if (!stringsMatch) errors.push(`${file.path}: needs a strings section before condition`);
  else if (!/^\s*\$[A-Za-z0-9_]*\s*=/m.test(stringsMatch[1])) {
    errors.push(`${file.path}: strings section needs at least one $string`);
  }

  const condition = /condition\s*:\s*([^\n]+)/.exec(file.text);
  if (!condition || !condition[1].trim()) errors.push(`${file.path}: needs a condition`);

  return {
    path: file.path,
    technique,
    name: rule?.[1] ?? '',
    id: technique,
    title: rule?.[1] ?? '',
    errors
  };
}

/**
 * @param {Control[]} controls
 * @param {RuleFile[]} sigmaFiles
 * @param {RuleFile[]} yaraFiles
 * @returns {{errors: string[], stats: RulesStats}}
 */
export function checkRules(controls, sigmaFiles, yaraFiles) {
  /** @type {string[]} */
  const errors = [];
  /** @type {Set<string>} */
  const techniques = new Set();
  /** @type {Set<string>} */
  const cases = new Set();

  for (const control of controls) {
    if (control.case) cases.add(control.case);
    for (const technique of control.mitre ?? []) {
      if (!TECHNIQUE.test(technique)) {
        errors.push(`${control.tool}: "${technique}" is not an ATT&CK technique id`);
      }
      techniques.add(technique);
    }
  }

  const sigma = sigmaFiles.map(readSigma);
  const yara = yaraFiles.map(readYara);

  for (const rule of [...sigma, ...yara]) errors.push(...rule.errors);

  /** @type {Set<string>} */
  const sigmaIds = new Set();
  for (const rule of sigma) {
    if (rule.id && sigmaIds.has(rule.id)) {
      errors.push(`${rule.path}: duplicate Sigma id ${rule.id}`);
    }
    if (rule.id) sigmaIds.add(rule.id);
  }

  const packs = [
    { label: 'sigma', rules: sigma },
    { label: 'yara', rules: yara }
  ];

  for (const pack of packs) {
    /** @type {Map<string, string[]>} */
    const byTechnique = new Map();
    for (const rule of pack.rules) {
      const paths = byTechnique.get(rule.technique) ?? [];
      paths.push(rule.path);
      byTechnique.set(rule.technique, paths);
    }
    for (const [technique, paths] of byTechnique) {
      if (!techniques.has(technique)) {
        errors.push(`${paths[0]}: technique ${technique} is not used by any blue-team control`);
      }
      if (paths.length > 1) {
        errors.push(`${paths.join(', ')}: more than one ${pack.label} rule for ${technique}`);
      }
    }
    for (const technique of techniques) {
      if (!byTechnique.has(technique)) {
        errors.push(`${technique}: no ${pack.label} rule in blue/rules/${pack.label}/`);
      }
    }
  }

  return {
    errors,
    stats: {
      techniques: techniques.size,
      sigma: sigma.length,
      yara: yara.length,
      cases: cases.size
    }
  };
}

