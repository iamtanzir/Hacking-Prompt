// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Pure rules for the first-hour playbooks (`blue/playbooks.json`).
 *
 * A detection without a decision is a dashboard. Each technique the controls map to gets
 * one playbook with three parts: what to do in the first hour, what to collect, and what
 * makes the incident escalate. The gate checks those exist and stay attached to techniques
 * that are actually covered, so a new control cannot land without a response step.
 *
 * @typedef {Object} Playbook
 * @property {string} technique
 * @property {string} title
 * @property {string[]} first_hour
 * @property {string[]} collect
 * @property {string[]} escalate_if
 *
 * @typedef {Object} PlaybookStats
 * @property {number} playbooks
 * @property {number} steps
 * @property {number} techniques techniques covered by a playbook
 */

/**
 * @param {Playbook[]} playbooks
 * @param {string[]} controlledTechniques
 * @returns {{errors: string[], stats: PlaybookStats}}
 */
export function checkPlaybooks(playbooks, controlledTechniques) {
  /** @type {string[]} */
  const errors = [];
  /** @type {Set<string>} */
  const controlled = new Set(controlledTechniques);
  /** @type {Set<string>} */
  const seen = new Set();

  if (!Array.isArray(playbooks) || playbooks.length === 0) {
    return { errors: ['blue/playbooks.json: no entries'], stats: { playbooks: 0, steps: 0, techniques: 0 } };
  }

  playbooks.forEach((playbook, index) => {
    const where = `blue/playbooks.json[${index}]`;
    const technique = typeof playbook?.technique === 'string' ? playbook.technique : '';
    if (!technique) {
      errors.push(`${where}: "technique" is required`);
      return;
    }
    if (seen.has(technique)) errors.push(`${where}: duplicate playbook for ${technique}`);
    seen.add(technique);
    if (!controlled.has(technique)) {
      errors.push(`${where}: ${technique} is not covered by blue/controls.json`);
    }
    if (typeof playbook.title !== 'string' || !playbook.title.trim()) {
      errors.push(`${where}: "title" is required`);
    }
    for (const field of ['first_hour', 'collect', 'escalate_if']) {
      const value = /** @type {Record<string, unknown>} */ (playbook)[field];
      if (!Array.isArray(value) || value.length === 0) {
        errors.push(`${where}: "${field}" must be a non-empty array`);
      } else if (value.some((entry) => typeof entry !== 'string' || !entry.trim())) {
        errors.push(`${where}: "${field}" entries must be non-empty strings`);
      }
    }
  });

  for (const technique of controlled) {
    if (!seen.has(technique)) errors.push(`${technique}: no first-hour playbook in blue/playbooks.json`);
  }

  return {
    errors,
    stats: {
      playbooks: playbooks.length,
      steps: playbooks.reduce(
        (sum, playbook) => sum + (playbook.first_hour?.length || 0) + (playbook.collect?.length || 0),
        0
      ),
      techniques: [...seen].filter((technique) => controlled.has(technique)).length
    }
  };
}
