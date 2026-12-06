// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Pure rules for the blue-platform inventory (`blue/tools.json`).
 *
 * The red side has an inventory of the tools the transcript names; this is the blue
 * equivalent — the platforms that have to produce the telemetry, hold the rules and run
 * the response. The interesting claim is not "we listed Splunk", it is **every technique
 * the controls map to has at least one platform that can see it**. That is what the
 * coverage rule below enforces, against the small set of categories that actually emit
 * telemetry.
 *
 * @typedef {Object} BlueTool
 * @property {string} name
 * @property {string} category
 * @property {string} licence
 * @property {string} url
 * @property {string[]} brings
 * @property {string[]} techniques
 *
 * @typedef {Object} ToolsStats
 * @property {number} tools
 * @property {number} openSource
 * @property {number} techniques
 * @property {number} blindSpots techniques no telemetry platform covers
 */

/** Categories a tool may declare. */
export const CATEGORIES = new Set([
  'telemetry',
  'siem',
  'edr',
  'ndr',
  'dfir',
  'threat-intel',
  'response',
  'detection-content',
  'hardening',
  'validation'
]);

/** Licence states, coarse on purpose: the question is "can a reader run it". */
export const LICENCES = new Set(['open', 'source-available', 'commercial', 'built-in']);

/**
 * Categories that produce telemetry or query it. A detection-content entry (a rule pack,
 * a scanner) does not prove you can see the technique on your estate, so it cannot close a
 * coverage gap on its own.
 */
export const TELEMETRY_CATEGORIES = new Set(['telemetry', 'siem', 'edr', 'ndr', 'dfir']);

const TECHNIQUE = /^T\d{4}(\.\d{3})?$/;

/**
 * @param {BlueTool[]} tools
 * @param {string[]} controlledTechniques every technique blue/controls.json maps to
 * @returns {{errors: string[], stats: ToolsStats}}
 */
export function checkBlueTools(tools, controlledTechniques) {
  /** @type {string[]} */
  const errors = [];
  /** @type {Set<string>} */
  const names = new Set();
  /** @type {Set<string>} */
  const controlled = new Set(controlledTechniques);
  /** @type {Set<string>} */
  const seenTechniques = new Set();

  if (!Array.isArray(tools) || tools.length === 0) {
    return { errors: ['blue/tools.json: no entries'], stats: { tools: 0, openSource: 0, techniques: 0, blindSpots: 0 } };
  }

  tools.forEach((tool, index) => {
    const where = `blue/tools.json[${index}]`;
    if (!tool || typeof tool !== 'object') {
      errors.push(`${where}: not an object`);
      return;
    }
    if (typeof tool.name !== 'string' || !tool.name.trim()) errors.push(`${where}: "name" is required`);
    else if (names.has(tool.name)) errors.push(`${where}: duplicate tool "${tool.name}"`);
    else names.add(tool.name);

    if (!CATEGORIES.has(String(tool.category))) {
      errors.push(`${where}: category "${tool.category}" is not one of ${[...CATEGORIES].join(', ')}`);
    }
    if (!LICENCES.has(String(tool.licence))) {
      errors.push(`${where}: licence "${tool.licence}" is not one of ${[...LICENCES].join(', ')}`);
    }
    if (typeof tool.url !== 'string' || !/^https:\/\/\S+$/.test(tool.url)) {
      errors.push(`${where}: "url" must be an https link`);
    }
    if (!Array.isArray(tool.brings) || tool.brings.length === 0) {
      errors.push(`${where}: "brings" must list what the platform gives you`);
    } else if (tool.brings.some((entry) => typeof entry !== 'string' || !entry.trim())) {
      errors.push(`${where}: "brings" entries must be non-empty strings`);
    }

    if (!Array.isArray(tool.techniques) || tool.techniques.length === 0) {
      errors.push(`${where}: "techniques" must be a non-empty array`);
      return;
    }
    /** @type {Set<string>} */
    const own = new Set();
    for (const technique of tool.techniques) {
      if (!TECHNIQUE.test(String(technique))) {
        errors.push(`${where}: "${technique}" is not an ATT&CK technique id (T1234 or T1234.001)`);
        continue;
      }
      if (own.has(technique)) errors.push(`${where}: "${technique}" listed twice`);
      own.add(technique);
      if (!controlled.has(technique)) {
        errors.push(`${where}: "${technique}" is not covered by blue/controls.json`);
        continue;
      }
      if (TELEMETRY_CATEGORIES.has(String(tool.category))) seenTechniques.add(technique);
    }
  });

  const blindSpots = [...controlled].filter((technique) => !seenTechniques.has(technique)).sort();
  for (const technique of blindSpots) {
    errors.push(`${technique}: no telemetry, SIEM, EDR, NDR or DFIR platform in blue/tools.json covers it`);
  }

  return {
    errors,
    stats: {
      tools: tools.length,
      openSource: tools.filter((tool) => tool.licence === 'open').length,
      techniques: seenTechniques.size,
      blindSpots: blindSpots.length
    }
  };
}
