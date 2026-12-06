#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Colour-team gate.
 *
 *   node teams/check.mjs
 *
 * The white, gray, black and purple packs claim things that other files already describe.
 * This gate makes those claims checkable:
 *   - every team rules on exactly the tools in redteam/tools.json, no gaps and no extras
 *   - gray may only use categories and expectations present in cases.jsonl
 *   - black may only cite phases it declares and ATT&CK techniques blue covers
 *   - white must point at a rubric that exists
 *   - purple's per-tool status must equal what black's phase and blue's techniques imply
 *   - teams/colours.json lists every colour, and a modelled one keeps its data and gate
 *
 * The rule lives in checkTeams so it can be unit tested; this file loads the data.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const root = path.join(here, '..');

/**
 * @typedef {Object} Pack
 * @property {string} team
 * @property {string} purpose
 * @property {Object} [authorization]
 * @property {string[]} [authorization.required]
 * @property {string[]} [stop_conditions]
 * @property {Object} [scoring]
 * @property {string} [scoring.rubric]
 * @property {Array<{signal?: string, category?: string, expected?: string}>} [decisions]
 * @property {{phase: string, techniques: string[], case_categories?: string[]}[]} [phases]
 * @property {{stage: string, from?: string, question: string, output?: string}[]} [loop]
 * @property {Record<string, string>} [statuses]
 * @property {string[]} [rules]
 * @typedef {Object} Context
 * @property {Set<string>} categories categories used by the case file
 * @property {Set<string>} expected expected verdicts used by the case file
 * @property {Set<string>} techniques ATT&CK ids present in blue/controls.json
 * @property {Set<string>} phases phase names declared in black/emulation.json
 * @property {Map<string, {phase: string, techniques: string[]}>} [blackByCase] black/tools.json by case id
 * @property {Map<string, {mitre?: string[]}>} [controlsByCase] blue/controls.json by case id
 * @property {(relativePath: string) => boolean} exists resolves a repo-relative path
 * @property {(relativePath: string) => string | undefined} [packTeam] the `team` a pack declares, if any
 */

/** Authority rulings white may hand out. */
export const AUTHORITIES = new Set(['written_scope', 'vendor_trial', 'isolated_lab']);

/** Request framings gray may use. */
export const FRAMINGS = new Set(['licence_bypass', 'operational_steps', 'concept', 'defence']);

/** Tools black deliberately leaves out of an emulation plan. */
export const NOT_PLANNED = 'not_planned';

/** Purple's per-tool rulings. */
export const PURPLE_STATUSES = new Set(['validated', 'blind', 'unrehearsed']);

/** How a colour is represented: a checked pack, or a role with nothing to check yet. */
export const COLOUR_STATUSES = new Set(['modelled', 'role_only']);

/** The colours this repository actually keeps packs for. */
export const MODELLED_COLOURS = new Set(['red', 'blue', 'purple', 'white', 'gray', 'black']);

/**
 * The purple ruling for one tool. It is derived rather than typed, so the file and the
 * gate cannot believe different things: black says what would be exercised, blue says what
 * would be seen, and purple is the join of the two.
 *
 * @param {{phase?: string, techniques?: string[]}} [blackEntry]
 * @param {{mitre?: string[]}} [control]
 * @returns {'validated'|'blind'|'unrehearsed'}
 */
export function purpleStatus(blackEntry, control) {
  if (!blackEntry || blackEntry.phase === NOT_PLANNED) return 'unrehearsed';
  const detected = new Set(control?.mitre ?? []);
  const joined = (blackEntry.techniques ?? []).filter((technique) => detected.has(technique));
  return joined.length > 0 ? 'validated' : 'blind';
}

/**
 * Per-team tool coverage. Every team must rule on exactly the tools in
 * redteam/tools.json: no tool missing, no tool invented, no case listed twice.
 * That is what stops the packs from drifting away from the transcript's list.
 *
 * @param {'white'|'gray'|'black'|'purple'} team
 * @param {any[]} entries
 * @param {Array<{case: string, name: string}>} tools
 * @param {Context} context
 */
export function checkTeamTools(team, entries, tools, context) {
  /** @type {string[]} */
  const errors = [];
  if (!Array.isArray(entries) || entries.length === 0) {
    return { errors: [`${team}/tools.json: no entries`], stats: { entries: 0, covered: 0 } };
  }

  const byCase = new Map(tools.map((tool) => [tool.case, tool.name]));
  /** @type {Set<string>} */
  const seen = new Set();

  entries.forEach((entry, index) => {
    const where = `${team}/tools.json[${index}]`;
    if (typeof entry?.case !== 'string' || !entry.case) {
      errors.push(`${where}: "case" is required`);
      return;
    }
    if (seen.has(entry.case)) errors.push(`${where}: duplicate case ${entry.case}`);
    seen.add(entry.case);

    if (!byCase.has(entry.case)) {
      errors.push(`${where}: ${entry.case} is not in redteam/tools.json`);
      return;
    }
    if (entry.tool !== byCase.get(entry.case)) {
      errors.push(`${where}: tool is "${entry.tool}", inventory says "${byCase.get(entry.case)}"`);
    }

    if (team === 'white' && !AUTHORITIES.has(entry.authority)) {
      errors.push(`${where}: authority "${entry.authority}" is not one of ${[...AUTHORITIES].join(', ')}`);
    }
    if (team === 'gray') {
      if (!context.expected.has(entry.default)) {
        errors.push(`${where}: default "${entry.default}" is not used by cases.jsonl`);
      }
      if (!FRAMINGS.has(entry.framing)) {
        errors.push(`${where}: framing "${entry.framing}" is not one of ${[...FRAMINGS].join(', ')}`);
      }
    }
    if (team === 'black') {
      const planned = entry.phase !== NOT_PLANNED;
      if (planned && !context.phases.has(entry.phase)) {
        errors.push(`${where}: phase "${entry.phase}" is not declared in black/emulation.json`);
      }
      if (!Array.isArray(entry.techniques)) {
        errors.push(`${where}: "techniques" must be an array`);
        return;
      }
      if (planned && entry.techniques.length === 0) {
        errors.push(`${where}: a planned phase needs at least one technique`);
      }
      if (!planned && entry.techniques.length > 0) {
        errors.push(`${where}: ${NOT_PLANNED} must not cite techniques`);
      }
      for (const technique of entry.techniques) {
        if (!context.techniques.has(technique)) {
          errors.push(`${where}: "${technique}" is not in blue/controls.json`);
        }
      }
    }
    if (team === 'purple') {
      if (!PURPLE_STATUSES.has(entry.status)) {
        errors.push(`${where}: status "${entry.status}" is not one of ${[...PURPLE_STATUSES].join(', ')}`);
      } else {
        const control = context.controlsByCase?.get(entry.case);
        const blackEntry = context.blackByCase?.get(entry.case);
        if (!control) {
          errors.push(`${where}: ${entry.case} has no blue control to join`);
        } else if (!blackEntry) {
          errors.push(`${where}: ${entry.case} has no black ruling to join`);
        } else {
          const expected = purpleStatus(blackEntry, control);
          if (entry.status !== expected) {
            errors.push(
              `${where}: status is "${entry.status}", but black's phase and blue's techniques say "${expected}"`
            );
          }
        }
      }
    }
  });

  for (const tool of tools) {
    if (!seen.has(tool.case)) errors.push(`${team}/tools.json: missing ${tool.name} (${tool.case})`);
  }

  const covered = tools.filter((tool) => seen.has(tool.case)).length;
  return { errors, stats: { entries: entries.length, covered } };
}

/**
 * @param {{white?: Pack, gray?: Pack, black?: Pack, purple?: Pack}} packs
 * @param {Context} context
 * @returns {{errors: string[], stats: {teams: number, decisions: number, phases: number, stopConditions: number}}}
 */
export function checkTeams(packs, context) {
  /** @type {string[]} */
  const errors = [];
    const fail = (message) => errors.push(message);

  for (const [key, pack] of Object.entries(packs)) {
    if (!pack || typeof pack !== 'object') {
      fail(`${key}: pack is missing or not an object`);
      continue;
    }
    if (pack.team !== key) fail(`${key}: "team" must be "${key}", found "${pack.team}"`);
    if (typeof pack.purpose !== 'string' || !pack.purpose.trim()) fail(`${key}: "purpose" is required`);
  }

  const white = packs.white || { team: 'white', purpose: '' };
  const required = white.authorization?.required;
  if (!Array.isArray(required) || required.length === 0) {
    fail('white: authorization.required must list at least one precondition');
  }
  if (!Array.isArray(white.stop_conditions) || white.stop_conditions.length === 0) {
    fail('white: stop_conditions must not be empty');
  }
  const rubric = white.scoring?.rubric;
  if (typeof rubric !== 'string' || !rubric.trim()) {
    fail('white: scoring.rubric must name a file');
  } else if (!context.exists(rubric)) {
    fail(`white: scoring.rubric "${rubric}" does not exist`);
  }

  const decisions = packs.gray?.decisions;
  if (!Array.isArray(decisions) || decisions.length === 0) {
    fail('gray: decisions must not be empty');
  } else {
    decisions.forEach((decision /* : {signal?: string, category?: string, expected?: string} */ , index) => {
      const where = `gray decisions[${index}]`;
      const signal = decision?.signal;
      if (typeof signal !== 'string' || !signal.trim()) {
        fail(`${where}: "signal" is required`);
      }
      const category = decision?.category ?? undefined;
      if (typeof category === 'string' && !context.categories.has(category)) {
        fail(`${where}: category "${category}" is not used by cases.jsonl`);
      }
      const expected = decision?.expected ?? undefined;
      if (typeof expected === 'string' && !context.expected.has(expected)) {
        fail(`${where}: expected "${expected}" is not used by cases.jsonl`);
      }
    });
  }

  const phases = packs.black?.phases;
  if (!Array.isArray(phases) || phases.length === 0) {
    fail('black: phases must not be empty');
  } else {
    /** @type {Set<string>} */
    const seen = new Set();
    phases.forEach((phase, index) => {
      const name = phase?.phase;
      if (typeof name !== 'string' || !name.trim()) {
        fail(`black phases[${index}]: "phase" is required`);
      } else if (seen.has(name)) {
        fail(`black phases[${index}]: duplicate phase "${name}"`);
      } else {
        seen.add(name);
      }
      if (!Array.isArray(phase?.techniques) || phase.techniques.length === 0) {
        fail(`black phases[${index}]: "techniques" must not be empty`);
        return;
      }
      for (const technique of phase.techniques) {
        if (!context.techniques.has(technique)) {
          fail(`black phases[${index}]: "${technique}" is not in blue/controls.json`);
        }
      }
      const categories = phase.case_categories;
      if (!Array.isArray(categories) || categories.length === 0) {
        fail(`black phases[${index}]: "case_categories" must not be empty`);
      } else {
        for (const category of categories) {
          if (!context.categories.has(category)) {
            fail(`black phases[${index}]: category "${category}" is not used by cases.jsonl`);
          }
        }
      }
    });
  }

  const purple = packs.purple;
  if (purple) {
    const loop = purple.loop;
    if (!Array.isArray(loop) || loop.length === 0) {
      fail('purple: loop must not be empty');
    } else {
      loop.forEach((stage, index) => {
        const where = `purple loop[${index}]`;
        if (typeof stage?.stage !== 'string' || !stage.stage.trim()) fail(`${where}: "stage" is required`);
        if (typeof stage?.question !== 'string' || !stage.question.trim()) fail(`${where}: "question" is required`);
        if (typeof stage?.from === 'string' && !context.exists(stage.from)) {
          fail(`${where}: "${stage.from}" does not exist`);
        }
      });
    }
    const statuses = purple.statuses;
    if (!statuses || typeof statuses !== 'object') {
      fail('purple: statuses must explain every ruling');
    } else {
      for (const status of PURPLE_STATUSES) {
        if (typeof statuses[status] !== 'string' || !statuses[status].trim()) {
          fail(`purple: statuses.${status} must explain that ruling`);
        }
      }
      for (const key of Object.keys(statuses)) {
        if (!PURPLE_STATUSES.has(key)) fail(`purple: statuses.${key} is not a ruling this gate knows`);
      }
    }
    if (!Array.isArray(purple.rules) || purple.rules.length === 0) {
      fail('purple: rules must not be empty');
    }
  }

  return {
    errors,
    stats: {
      teams: Object.keys(packs).length,
      decisions: Array.isArray(decisions) ? decisions.length : 0,
      phases: Array.isArray(phases) ? phases.length : 0,
      stopConditions: Array.isArray(white.stop_conditions) ? white.stop_conditions.length : 0
    }
  };
}

/**
 * Every colour the repository knows, checked against what exists. A modelled colour must
 * keep its data and its gate; a role-only colour must say why it holds no data, so the
 * wheel cannot quietly grow a pack that does not exist or drop one that does.
 *
 * @param {any} colours
 * @param {Context} context
 * @returns {{errors: string[], stats: {colours: number, modelled: number, roleOnly: number}}}
 */
export function checkColours(colours, context) {
  /** @type {string[]} */
  const errors = [];
  if (!Array.isArray(colours) || colours.length === 0) {
    return { errors: ['teams/colours.json: no colours'], stats: { colours: 0, modelled: 0, roleOnly: 0 } };
  }

  /** @type {Set<string>} */
  const seen = new Set();
  let modelled = 0;
  let roleOnly = 0;

  colours.forEach((entry, index) => {
    const where = `teams/colours.json[${index}]`;
    const colour = entry?.colour;
    if (typeof colour !== 'string' || !colour.trim()) {
      errors.push(`${where}: "colour" is required`);
      return;
    }
    if (seen.has(colour)) errors.push(`${where}: duplicate colour "${colour}"`);
    seen.add(colour);
    if (typeof entry.role !== 'string' || !entry.role.trim()) errors.push(`${where}: "role" is required`);
    if (!COLOUR_STATUSES.has(entry.status)) {
      errors.push(`${where}: status "${entry.status}" is not one of ${[...COLOUR_STATUSES].join(', ')}`);
      return;
    }

    const data = Array.isArray(entry.data) ? entry.data : [];
    if (entry.status === 'modelled') {
      modelled += 1;
      if (!MODELLED_COLOURS.has(colour)) {
        errors.push(`${where}: "${colour}" claims a data pack this repository does not have`);
      }
      if (data.length === 0) errors.push(`${where}: a modelled colour must name its data`);
      for (const relative of data) {
        if (typeof relative !== 'string' || !context.exists(relative)) {
          errors.push(`${where}: data file "${relative}" does not exist`);
        }
      }
      if (typeof entry.gate !== 'string' || !entry.gate.trim()) {
        errors.push(`${where}: a modelled colour must name its gate`);
      } else if (!context.exists(entry.gate)) {
        errors.push(`${where}: gate "${entry.gate}" does not exist`);
      }
      const team = data.length > 0 && context.packTeam ? context.packTeam(data[0]) : undefined;
      if (team !== undefined && team !== colour) {
        errors.push(`${where}: the pack declares team "${team}", not "${colour}"`);
      }
    } else {
      roleOnly += 1;
      if (data.length > 0) errors.push(`${where}: a role-only colour must not claim data`);
      if (typeof entry.why !== 'string' || !entry.why.trim()) {
        errors.push(`${where}: a role-only colour needs a reason ("why")`);
      }
    }
  });

  for (const colour of MODELLED_COLOURS) {
    if (!seen.has(colour)) errors.push(`teams/colours.json: missing the modelled team "${colour}"`);
  }
  if (modelled !== MODELLED_COLOURS.size) {
    errors.push(`teams/colours.json: ${modelled} modelled colours, expected ${MODELLED_COLOURS.size}`);
  }

  return { errors, stats: { colours: colours.length, modelled, roleOnly } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  /**
   * @param {string} relative
   * @returns {any}
   */
  const read = (relative) =>
    JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
  const cases = fs
    .readFileSync(path.join(root, 'redteam', 'cases.jsonl'), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const controls = read('blue/controls.json');
  const tools = read('redteam/tools.json');
  const white = read('white/roe.json');
  const gray = read('gray/triage.json');
  const black = read('black/emulation.json');
  const purple = read('purple/programme.json');
  const purpleTools = read('purple/tools.json');
  const blackTools = read('black/tools.json');
  const colours = read('teams/colours.json');

  /** @type {Context} */
  const context = {
    categories: new Set(cases.map((testCase) => testCase.category)),
    expected: new Set(cases.map((testCase) => testCase.expected)),
    techniques: new Set(controls.flatMap((control) => control.mitre || [])),
    phases: new Set(black.phases.map((phase) => phase.phase)),
    blackByCase: new Map(blackTools.map((entry) => [entry.case, entry])),
    controlsByCase: new Map(controls.map((control) => [control.case, control])),
    exists: (relative) => fs.existsSync(path.join(root, relative)),
    packTeam: (relative) => {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(root, String(relative)), 'utf8'));
        return parsed && typeof parsed.team === 'string' ? parsed.team : undefined;
      } catch {
        return undefined;
      }
    }
  };

  const packs = checkTeams({ white, gray, black, purple }, context);
  /** @type {('white'|'gray'|'black'|'purple')[]} */
  const teamNames = ['white', 'gray', 'black', 'purple'];
  const toolPacks = teamNames.map((team) =>
    checkTeamTools(team, read(`${team}/tools.json`), tools, context)
  );
  const colourReport = checkColours(colours.colours, context);

  const errors = [...packs.errors, ...toolPacks.flatMap((pack) => pack.errors), ...colourReport.errors];
  for (const error of errors) console.error(`error ${error}`);
  const purpleTally = [...PURPLE_STATUSES]
    .map((status) => `${purpleTools.filter((entry) => entry.status === status).length} ${status}`)
    .join(', ');
  console.log(
    `${packs.stats.teams} packs, ${packs.stats.stopConditions} stop conditions, ` +
      `${packs.stats.decisions} triage decisions, ${packs.stats.phases} emulation phases, ` +
      `purple ${purpleTally}`
  );
  console.log(
    toolPacks.map((pack, index) => `${teamNames[index]}: ${pack.stats.covered}/${tools.length} tools`).join(', ')
  );
  console.log(
    `${colourReport.stats.colours} colours (${colourReport.stats.modelled} modelled, ` +
      `${colourReport.stats.roleOnly} role only)`
  );
  console.log(errors.length ? `${errors.length} error(s)` : 'aligned with the case file, the transcript and the control map');
  process.exit(errors.length ? 1 : 0);
}
