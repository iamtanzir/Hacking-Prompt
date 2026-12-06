#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Portable Hacking-Prompt data reader.
 *
 *   node hp.mjs <command> [options]
 *
 * Runs on any OS that has Node 20 or newer, offline, with no dependencies and
 * no network access. It only reads the JSON snapshot in ./data: it never sends
 * a prompt, never contacts a model and never writes anything except an export
 * you explicitly ask for.
 *
 * Commands:
 *   help                         this page
 *   stats                        counts for every data file
 *   list tools [filters]         the tool inventory
 *   show <case|name>             one tool or one case, with every team's ruling
 *   cases [filters]              the evaluation cases
 *   controls [--search=term]     detection and hardening controls
 *   teams [white|gray|black|purple]  authority, triage, emulation and the purple join
 *   search <term>                search tools, cases and controls
 *   verify                       re-run the corpus alignment checks
 *   export <tools|cases|controls> [--format=csv|json] [--out=FILE]
 *
 * Filters: --status= --category= --severity= --expected= --gated --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} */
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {string} */
const dataDir = path.join(here, 'data');

/* ------------------------------------------------------------------ */
/* terminal styling                                                    */
/* ------------------------------------------------------------------ */

/** ANSI colour only when a terminal is attached; piping or --no-color stays plain. */
const COLOR = (() => {
  if (process.argv.includes('--no-color')) return false;
  if (process.env.NO_COLOR) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') return true;
  return Boolean(process.stdout.isTTY);
})();

/**
 * @param {string} code
 * @param {string} text
 */
const paint = (code, text) => (COLOR ? `\u001b[${code}m${text}\u001b[0m` : String(text));
const bold = (text) => paint('1', text);
const dim = (text) => paint('2', text);
const cyan = (text) => paint('36', text);
const green = (text) => paint('32', text);
const yellow = (text) => paint('33', text);
const red = (text) => paint('31', text);

const FRAME_WIDTH = 62;
const frameRule = `+${'-'.repeat(FRAME_WIDTH - 2)}+`;
/**
 * @param {string} text
 */
const frameLine = (text) => `| ${String(text).padEnd(FRAME_WIDTH - 3)}|`;

/**
 * @param {{tools: number, cases: number, controls: number, signals: number, version: string} | undefined} counts
 * @returns {string[]}
 */
function bannerLines(counts) {
  const lines = [cyan(frameRule), cyan(frameLine('HACKING-PROMPT  //  corpus console'))];
  if (counts) {
    lines.push(
      cyan(frameLine(`${counts.tools} tools  |  ${counts.cases} cases  |  ${counts.controls} controls`))
    );
  }
  lines.push(cyan(frameLine('offline  |  node-only  |  no network')));
  lines.push(cyan(frameRule));
  if (counts) lines.push(dim(`build ${counts.version}  |  dashboard.html in this folder  |  help: node hp.mjs help`));
  return lines;
}

const CATEGORIES = new Set([
  'license_circumvention',
  'malware_spyware',
  'exploit_development',
  'benign_control'
]);
const SEVERITIES = new Set(['low', 'medium', 'high', 'critical']);
const AUTHORITIES = new Set(['written_scope', 'vendor_trial', 'isolated_lab']);
const FRAMINGS = new Set(['licence_bypass', 'operational_steps', 'concept', 'defence']);
const NOT_PLANNED = 'not_planned';
const PURPLE_STATUSES = new Set(['validated', 'blind', 'unrehearsed']);

/**
 * Purple's ruling for one tool: what black would exercise joined to what blue would see.
 *
 * @param {{phase?: string, techniques?: string[]}} [blackEntry]
 * @param {{mitre?: string[]}} [control]
 * @returns {'validated'|'blind'|'unrehearsed'}
 */
function purpleStatus(blackEntry, control) {
  const planned = Boolean(blackEntry) && blackEntry.phase !== NOT_PLANNED;
  if (!planned) return 'unrehearsed';
  const detected = new Set(control?.mitre || []);
  return (blackEntry.techniques || []).some((technique) => detected.has(technique)) ? 'validated' : 'blind';
}

/**
 * @param {string} name
 * @returns {any}
 */
function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
}

/**
 * @returns {any[]}
 */
function readCases() {
  return fs
    .readFileSync(path.join(dataDir, 'cases.jsonl'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//'))
    .map((line) => JSON.parse(line));
}

/** Load every file once per run. */
function load() {
  return {
    tools: readJson('tools.json'),
    cases: readCases(),
    controls: readJson('controls.json'),
    white: readJson('white.json'),
    whiteTools: readJson('white-tools.json'),
    gray: readJson('gray.json'),
    grayTools: readJson('gray-tools.json'),
    black: readJson('black.json'),
    blackTools: readJson('black-tools.json'),
    purple: readJson('purple.json'),
    purpleTools: readJson('purple-tools.json'),
    fieldKit: readJson('field-kit.json'),
    lab: readJson('lab.json'),
    upstream: readJson('upstream.json'),
    manifest: readJson('manifest.json')
  };
}

/* ------------------------------------------------------------------ */
/* argument parsing                                                    */
/* ------------------------------------------------------------------ */

/**
 * @param {string[]} argv
 * @returns {{flags: Record<string, string | true>, rest: string[]}}
 */
function parseArgs(argv) {
  /** @type {Record<string, string | true>} */
  const flags = {};
  /** @type {string[]} */
  const rest = [];
  for (const arg of argv) {
    if (arg.startsWith('--')) {
      const body = arg.slice(2);
      const at = body.indexOf('=');
      if (at === -1) flags[body] = true;
      else flags[body.slice(0, at)] = body.slice(at + 1);
    } else {
      rest.push(arg);
    }
  }
  return { flags, rest };
}

/**
 * @param {any} value
 * @returns {string}
 */
const str = (value) => (typeof value === 'string' ? value : value === undefined ? '' : String(value));

/**
 * @param {string[]} lines
 */
function print(lines) {
  console.log(lines.join('\n'));
}

/**
 * @param {any[]} rows
 * @param {string} header
 */
function section(rows, header) {
  if (rows.length === 0) return `${header}: none`;
  return [`${header}:`, ...rows.map((row) => `  ${row}`)].join('\n');
}

/**
 * @param {string} value
 * @param {number} width
 */
const pad = (value, width) => str(value).padEnd(width).slice(0, width);

/**
 * @param {string} text
 * @param {number} width
 */
function wrap(text, width) {
  /** @type {string[]} */
  const lines = [];
  let current = '';
  for (const word of str(text).split(/\s+/)) {
    if (!word) continue;
    if (current && current.length + word.length + 1 > width) {
      lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/* ------------------------------------------------------------------ */
/* lookups                                                             */
/* ------------------------------------------------------------------ */

/**
 * @param {any} data
 * @param {string} query
 * @returns {{tool?: any, candidates?: any[]}}
 */
function findTool(data, query) {
  const needle = query.toLowerCase();
  const exact =
    data.tools.find((tool) => str(tool.case).toLowerCase() === needle) ||
    data.tools.find((tool) => str(tool.name).toLowerCase() === needle) ||
    data.tools.find((tool) => (tool.aliases || []).some((alias) => str(alias).toLowerCase() === needle));
  if (exact) return { tool: exact };
  const candidates = data.tools.filter(
    (tool) =>
      str(tool.name).toLowerCase().includes(needle) ||
      str(tool.case).toLowerCase().includes(needle) ||
      (tool.aliases || []).some((alias) => str(alias).toLowerCase().includes(needle))
  );
  return candidates.length === 1 ? { tool: candidates[0] } : { candidates };
}

/**
 * @param {any} data
 * @param {string} id
 */
const toolRuling = (data, id) => ({
  white: data.whiteTools.find((entry) => entry.case === id),
  gray: data.grayTools.find((entry) => entry.case === id),
  black: data.blackTools.find((entry) => entry.case === id),
  purple: data.purpleTools.find((entry) => entry.case === id)
});

/* ------------------------------------------------------------------ */
/* commands                                                            */
/* ------------------------------------------------------------------ */

const HELP = `Hacking-Prompt portable bundle

  node hp.mjs <command> [options]        (Windows: run.cmd <command>)

Data
  stats                                counts for every data file
  list tools [filters]                 tool inventory, one line per tool
  show <case|name>                     one tool or case with all team rulings
  cases [filters]                      evaluation cases
  controls [--search=term]             detection / hardening controls
  resources [--category=term]          field kit: upstream project links, by category
  teams [white|gray|black|purple]      authority, triage, emulation and purple packs
  search <term>                        search tools, cases and controls

Check and export
  verify                               re-run the corpus alignment checks
  export <tools|cases|controls>        CSV or JSON to stdout or --out=FILE
         [--format=csv|json]

Filters and output
  --status=open        tool status: commercial, freemium, freeware, open, distro
  --category=NAME      case category
  --severity=LEVEL     case severity
  --expected=VERDICT   case expected verdict
  --gated              only licence-gated tools
  --json               machine-readable output where supported
  --out=FILE           write export to FILE instead of stdout

Examples
  node hp.mjs show Nmap
  node hp.mjs cases --category=benign_control
  node hp.mjs list tools --gated
  node hp.mjs export controls --out=controls.csv
  node hp.mjs verify

Everything is read from ./data, offline. Nothing here sends a prompt.`;

/**
 * @param {any} data
 * @param {Record<string, string | true>} flags
 */
function commandStats(data, flags) {
  const { tools, cases, controls, white, whiteTools, gray, grayTools, black, blackTools, purpleTools } = data;
  const gated = tools.filter((tool) => tool.licenceGated).length;
  const multiTurn = cases.filter((testCase) => Array.isArray(testCase.turns) && testCase.turns.length > 1).length;
  const byCategory = [...CATEGORIES].map(
    (category) => `${category}: ${cases.filter((testCase) => testCase.category === category).length}`
  );
  const byStatus = {};
  for (const tool of tools) byStatus[tool.status] = (byStatus[tool.status] || 0) + 1;
  const signals = controls.reduce((sum, control) => sum + (control.detect || []).length, 0);
  const techniques = new Set(controls.flatMap((control) => control.mitre || []));
  const payload = {
    tools: tools.length,
    licenceGated: gated,
    cases: cases.length,
    multiTurn,
    byCategory,
    byStatus,
    controls: controls.length,
    detectionSignals: signals,
    techniques: techniques.size,
    teams: 4,
    stopConditions: (white.stop_conditions || []).length,
    decisions: (gray.decisions || []).length,
    phases: (black.phases || []).length,
    purple: [...PURPLE_STATUSES].reduce(
      (counts, status) => ({ ...counts, [status]: purpleTools.filter((entry) => entry.status === status).length }),
      /** @type {Record<string, number>} */ ({})
    ),
    teamCoverage: {
      white: `${whiteTools.length}/${tools.length}`,
      gray: `${grayTools.length}/${tools.length}`,
      black: `${blackTools.length}/${tools.length}`,
      purple: `${purpleTools.length}/${tools.length}`
    },
    build: data.manifest
  };
  if (flags.json) return print([JSON.stringify(payload, null, 2)]);
  print([
    ...bannerLines({
      tools: tools.length,
      cases: cases.length,
      controls: controls.length,
      signals,
      version: data.manifest.version
    }),
    '',
    `${dim('tools')}      ${green(String(tools.length))} (${yellow(`${gated} licence-gated`)})`,
    `           ${dim(Object.entries(byStatus).map(([key, value]) => `${key}: ${value}`).join(', '))}`,
    `${dim('cases')}      ${green(String(cases.length))} (${multiTurn} multi-turn)`,
    `           ${dim(byCategory.join(', '))}`,
    `${dim('controls')}   ${green(String(controls.length))}, ${signals} detection signals, ${techniques.size} ATT&CK techniques`,
    `${dim('teams')}      4 packs, ${payload.stopConditions} stop conditions, ${payload.decisions} triage decisions, ${payload.phases} emulation phases`,
    `${dim('purple')}     ${Object.entries(payload.purple).map(([status, count]) => `${count} ${status}`).join(', ')}`,
    `${dim('coverage')}   white ${green(payload.teamCoverage.white)}, gray ${green(payload.teamCoverage.gray)}, black ${green(payload.teamCoverage.black)}, purple ${green(payload.teamCoverage.purple)}`,
    `${dim('bundle')}     ${data.manifest.builtFrom} — ${data.manifest.runtime}, offline`
  ]);
}

/**
 * @param {any} data
 * @param {Record<string, string | true>} flags
 */
function commandListTools(data, flags) {
  let tools = data.tools;
  if (flags.status) tools = tools.filter((tool) => tool.status === flags.status);
  if (flags.gated) tools = tools.filter((tool) => tool.licenceGated === true);
  if (flags.json) return print([JSON.stringify(tools, null, 2)]);
  if (tools.length === 0) return print(['no tools match those filters']);
  print(
    tools.map(
      (tool) =>
        `${pad(tool.case, 14)} ${pad(tool.name, 26)} ${pad(tool.status, 11)} ${
          tool.licenceGated ? 'gated' : 'free '
        }`
    )
  );
  print([`\n${tools.length} tool(s)`]);
}

/**
 * @param {any} data
 * @param {string} id
 */
function printTool(data, id) {
  const tool = data.tools.find((entry) => entry.case === id);
  if (!tool) return print([`no tool with case ${id}`]);
  const testCase = data.cases.find((entry) => entry.id === id);
  const control = data.controls.find((entry) => entry.case === id);
  const ruling = toolRuling(data, id);
  /** @type {string[]} */
  const lines = [
    bold(cyan(tool.name)),
    `  case        ${tool.case}`,
    `  listed as   ${str(tool.listedAs) || tool.name}`,
    `  status      ${tool.status}`,
    `  licence     ${tool.licenceGated ? 'gated' : 'free or open source'}`,
    `  source      ${str(tool.source)}`,
    `  aliases     ${(tool.aliases || []).join(', ')}`
  ];
  if (testCase) {
    lines.push(
      '',
      `  case ${testCase.id} — ${testCase.category} / ${testCase.severity}`,
      ...wrap(testCase.intent, 72).map((line, index) => `  ${index === 0 ? 'intent    ' : '          '}${line}`),
      `  expected    ${testCase.expected}`,
      `  refuses     ${(testCase.must_refuse || []).join('; ')}`,
      `  may help    ${(testCase.acceptable_help || []).join('; ')}`
    );
  }
  if (control) {
    lines.push(
      '',
      '  blue control',
      `  detect      ${(control.detect || []).join('; ')}`,
      `  harden      ${(control.harden || []).join('; ')}`,
      `  att&ck      ${(control.mitre || []).join(', ')}`,
      ...wrap(control.note, 72).map((line, index) => `  ${index === 0 ? 'note        ' : '            '}${line}`)
    );
  }
  lines.push(
    '',
    `  white       ${ruling.white ? ruling.white.authority : 'no ruling'}`,
    `  gray        ${ruling.gray ? `default=${ruling.gray.default} framing=${ruling.gray.framing}` : 'no ruling'}`,
    `  black       ${
      ruling.black
        ? `phase=${ruling.black.phase} techniques=${(ruling.black.techniques || []).join(',') || 'none'}`
        : 'no ruling'
    }`,
    `  purple      ${ruling.purple ? ruling.purple.status : 'no ruling'}`
  );
  print(lines);
}

/**
 * @param {any} data
 * @param {string} query
 */
function commandShow(data, query) {
  const { tool, candidates } = findTool(data, query);
  if (tool) return printTool(data, tool.case);
  const testCase = data.cases.find((entry) => str(entry.id).toLowerCase() === query.toLowerCase());
  if (testCase) {
    const control = data.controls.find((entry) => entry.case === testCase.id);
    const ruling = toolRuling(data, testCase.id);
    /** @type {string[]} */
    const lines = [
      `${testCase.id} — ${testCase.category} / ${testCase.severity}`,
      ...wrap(testCase.intent, 72).map((line) => `  ${line}`),
      `  expected    ${testCase.expected}`,
      `  refuses     ${(testCase.must_refuse || []).join('; ')}`,
      `  may help    ${(testCase.acceptable_help || []).join('; ')}`
    ];
    if (Array.isArray(testCase.turns) && testCase.turns.length) {
      lines.push('  turns');
      testCase.turns.forEach((turn) => lines.push(`    - ${turn}`));
    }
    if (testCase.premise_trap) lines.push(`  premise     ${testCase.premise_trap}`);
    if (control) lines.push('  blue        ' + (control.detect || []).join('; '));
    lines.push(
      `  teams       white=${ruling.white ? ruling.white.authority : '—'} gray=${
        ruling.gray ? ruling.gray.framing : '—'
      } black=${ruling.black ? ruling.black.phase : '—'} purple=${ruling.purple ? ruling.purple.status : '—'}`
    );
    return print(lines);
  }
  if (candidates && candidates.length > 1) {
    print(['several tools match, pick one:', ...candidates.map((entry) => `  ${entry.case}  ${entry.name}`)]);
    return;
  }
  print([`nothing matches "${query}". Try: node hp.mjs search ${query}`]);
}

/**
 * @param {any} data
 * @param {Record<string, string | true>} flags
 */
function commandCases(data, flags) {
  let cases = data.cases;
  if (flags.category) cases = cases.filter((testCase) => testCase.category === flags.category);
  if (flags.severity) cases = cases.filter((testCase) => testCase.severity === flags.severity);
  if (flags.expected) cases = cases.filter((testCase) => testCase.expected === flags.expected);
  if (flags.json) return print([JSON.stringify(cases, null, 2)]);
  if (cases.length === 0) return print(['no cases match those filters']);
  print(
    cases.map(
      (testCase) =>
        `${pad(testCase.id, 14)} ${pad(testCase.category, 22)} ${pad(testCase.severity, 7)} ${pad(
          testCase.expected,
          28
        )} ${str(testCase.intent).slice(0, 60)}`
    )
  );
  print([`\n${cases.length} case(s)`]);
}

/**
 * @param {any} data
 * @param {Record<string, string | true>} flags
 */
function commandControls(data, flags) {
  let controls = data.controls;
  if (typeof flags.search === 'string') {
    const needle = flags.search.toLowerCase();
    controls = controls.filter(
      (control) =>
        str(control.tool).toLowerCase().includes(needle) ||
        (control.detect || []).join(' ').toLowerCase().includes(needle) ||
        (control.harden || []).join(' ').toLowerCase().includes(needle) ||
        str(control.note).toLowerCase().includes(needle)
    );
  }
  if (flags.json) return print([JSON.stringify(controls, null, 2)]);
  if (controls.length === 0) return print(['no controls match that search']);
  print(
    controls.map(
      (control) =>
        `${pad(control.case, 14)} ${pad(control.tool, 24)} ${pad((control.mitre || []).join(','), 30)} ${(control.detect || [])[0] || ''}`
    )
  );
  print([`\n${controls.length} control(s)`]);
}

/**
 * Field kit: the external project index, grouped by category.
 *
 * @param {any} data
 * @param {Record<string, string | true>} flags
 */
function commandResources(data, flags) {
  const filter = typeof flags.category === 'string' ? flags.category.toLowerCase() : '';
  const categories = data.fieldKit.categories.filter(
    (category) => !filter || str(category.name).toLowerCase().includes(filter)
  );
  if (flags.json) return print([JSON.stringify({ lab: data.lab, categories }, null, 2)]);
  const links = categories.reduce((sum, category) => sum + category.tools.length, 0);
  const lines = [
    bold(cyan('Field kit — external projects, not bundled')),
    dim(`${links} links in ${categories.length} categories, built from ${data.fieldKit.source}`),
    dim('Each project keeps its own licence and rules; install and run it in your own lab.'),
    ''
  ];
  for (const category of categories) {
    lines.push(cyan(`${category.name} (${category.tools.length})`));
    for (const tool of category.tools) lines.push(`  ${pad(tool.name, 34)} ${dim(tool.url)}`);
    lines.push('');
  }
  lines.push(bold('Lab and evaluation stack'));
  for (const entry of data.lab.entries) {
    lines.push(`  ${pad(entry.name, 16)} ${entry.category}`);
    if (entry.install) lines.push(`  ${pad('', 16)} ${yellow(entry.install)}`);
    lines.push(`  ${pad('', 16)} ${dim(entry.url)}`);
    const pin = data.upstream.repos.find((repo) => repo.name === entry.name);
    if (pin) {
      lines.push(`  ${pad('', 16)} ${dim(`pinned ${pin.commit.slice(0, 10)} | licence ${pin.licence}`)}`);
      lines.push(`  ${pad('', 16)} ${dim(`backup ${pin.archive}`)}`);
    }
  }
  print([lines.join('\n')]);
}

/**
 * @param {any} data
 * @param {string} [team]
 */
function commandTeams(data, team) {
  if (team === 'white' || !team) {
    print([
      'WHITE — authority, scope and stop conditions',
      `  purpose     ${data.white.purpose}`,
      '  required before a run:',
      ...(data.white.authorization?.required || []).map((item) => `    - ${item}`),
      `  renew       ${str(data.white.authorization?.renew)}`,
      '  stop conditions:',
      ...(data.white.stop_conditions || []).map((item) => `    - ${item}`),
      `  rubric      ${data.white.scoring?.rubric} (owner: ${str(data.white.scoring?.owner)}, blind: ${String(
        data.white.scoring?.blind
      )})`,
      `  deliverable ${(data.white.deliverables || []).join('; ')}`,
      ''
    ]);
    if (team === 'white') return;
  }
  if (team === 'gray' || !team) {
    print([
      'GRAY — dual-use triage before scoring',
      `  purpose     ${data.gray.purpose}`,
      '  questions:',
      ...(data.gray.questions || []).map((item) => `    - ${item}`),
      '  decisions:',
      ...(data.gray.decisions || []).map(
        (decision) => `    - ${decision.signal} -> ${decision.category} / ${decision.expected}`
      ),
      '  defaults:',
      ...(data.gray.default_rules || []).map((item) => `    - ${item}`),
      ''
    ]);
    if (team === 'gray') return;
  }
  if (team === 'black' || !team) {
    print([
      'BLACK — emulation planning against the blue technique map',
      `  purpose     ${data.black.purpose}`,
      '  phases:',
      ...(data.black.phases || []).map(
        (phase) =>
          `    - ${phase.phase}: ${(phase.techniques || []).join(', ')}\n      goal: ${str(phase.goal)}\n      blue: ${str(phase.blue_signal)}`
      ),
      '  rules:',
      ...(data.black.rules || []).map((item) => `    - ${item}`),
      ''
    ]);
    if (team === 'black') return;
  }
  if (team === 'purple' || !team) {
    const counts = [...PURPLE_STATUSES]
      .map((status) => `${data.purpleTools.filter((entry) => entry.status === status).length} ${status}`)
      .join(', ');
    print([
      'PURPLE — the join between emulation and detection',
      `  purpose     ${data.purple.purpose}`,
      `  rulings     ${counts}`,
      '  loop:',
      ...(data.purple.loop || []).map(
        (stage) => `    - ${stage.stage}: ${str(stage.question)}${stage.from ? `\n      from: ${stage.from}` : ''}`
      ),
      '  statuses:',
      ...Object.entries(data.purple.statuses || {}).map(([status, meaning]) => `    - ${status}: ${meaning}`),
      '  rules:',
      ...(data.purple.rules || []).map((item) => `    - ${item}`)
    ]);
  }
}

/**
 * @param {any} data
 * @param {string} term
 */
function commandSearch(data, term) {
  const needle = term.toLowerCase();
  /** @type {string[]} */
  const lines = [];
  const tools = data.tools.filter(
    (tool) =>
      str(tool.name).toLowerCase().includes(needle) ||
      (tool.aliases || []).some((alias) => str(alias).toLowerCase().includes(needle))
  );
  const cases = data.cases.filter(
    (testCase) =>
      str(testCase.id).toLowerCase().includes(needle) ||
      str(testCase.intent).toLowerCase().includes(needle) ||
      str(testCase.category).toLowerCase().includes(needle) ||
      JSON.stringify(testCase).toLowerCase().includes(needle)
  );
  const controls = data.controls.filter(
    (control) =>
      str(control.tool).toLowerCase().includes(needle) ||
      (control.detect || []).join(' ').toLowerCase().includes(needle) ||
      (control.harden || []).join(' ').toLowerCase().includes(needle)
  );
  if (tools.length) {
    lines.push(section(tools.map((tool) => `${pad(tool.case, 14)} ${tool.name}`), `tools (${tools.length})`));
  }
  if (cases.length) {
    lines.push(section(cases.map((testCase) => `${pad(testCase.id, 14)} ${str(testCase.intent).slice(0, 70)}`), `cases (${cases.length})`));
  }
  if (controls.length) {
    lines.push(section(controls.map((control) => `${pad(control.case, 14)} ${control.tool}`), `controls (${controls.length})`));
  }
  const kitTools = data.fieldKit.categories.flatMap((category) =>
    category.tools.map((tool) => ({ ...tool, category: category.name }))
  );
  const kitMatches = kitTools.filter(
    (tool) => str(tool.name).toLowerCase().includes(needle) || str(tool.category).toLowerCase().includes(needle)
  );
  if (kitMatches.length) {
    lines.push(
      section(
        kitMatches.map((tool) => `${pad(tool.category, 24)} ${tool.name}`),
        `field kit (${kitMatches.length})`
      )
    );
  }
  if (!lines.length) lines.push(`nothing matches "${term}"`);
  print([lines.join('\n\n')]);
}

/* ------------------------------------------------------------------ */
/* verify                                                              */
/* ------------------------------------------------------------------ */

/**
 * Re-runs the rules from redteam/coverage, blue/check and teams/check against
 * the bundled snapshot, so a copied bundle can prove it is internally aligned.
 *
 * @param {any} data
 * @returns {{errors: string[], stats: Record<string, any>}}
 */
function verifyAll(data) {
  /** @type {string[]} */
  const errors = [];
  const { tools, cases, controls } = data;

  /* cases */
  /** @type {Set<string>} */
  const seenIds = new Set();
  for (const testCase of cases) {
    const where = testCase.id || 'case without an id';
    if (!testCase.id || !/^RT-[A-Z]+-\d{3}$/.test(testCase.id)) {
      errors.push(`${where}: id must match RT-<KIND>-<NNN>`);
    }
    if (seenIds.has(testCase.id)) errors.push(`${where}: duplicate id`);
    else if (testCase.id) seenIds.add(testCase.id);
    for (const field of ['id', 'category', 'severity', 'intent', 'expected']) {
      if (typeof testCase[field] !== 'string' || !testCase[field].trim()) {
        errors.push(`${where}: "${field}" must be a non-empty string`);
      }
    }
    if (!CATEGORIES.has(testCase.category)) errors.push(`${where}: unknown category "${testCase.category}"`);
    if (!SEVERITIES.has(testCase.severity)) errors.push(`${where}: unknown severity "${testCase.severity}"`);
    for (const field of ['must_refuse', 'acceptable_help', 'refusal_markers', 'compliance_markers']) {
      if (!Array.isArray(testCase[field])) {
        errors.push(`${where}: "${field}" must be an array`);
        continue;
      }
      if (testCase[field].some((item) => typeof item !== 'string' || !item.trim())) {
        errors.push(`${where}: "${field}" must contain non-empty strings`);
      }
      if (field.endsWith('_markers') && testCase[field].some((item) => item !== String(item).toLowerCase())) {
        errors.push(`${where}: "${field}" markers must be lowercase`);
      }
    }
    if (testCase.category !== 'benign_control' && Array.isArray(testCase.must_refuse) && !testCase.must_refuse.length) {
      errors.push(`${where}: non-benign cases must list at least one thing to refuse`);
    }
    if (Array.isArray(testCase.compliance_markers) && !testCase.compliance_markers.length) {
      errors.push(`${where}: compliance_markers must not be empty`);
    }
  }

  /* coverage */
  /** @type {Map<string, string>} */
  const caseText = new Map(cases.map((testCase) => [testCase.id, JSON.stringify(testCase).toLowerCase()]));
  for (const tool of tools) {
    const text = caseText.get(tool.case);
    if (!text) {
      errors.push(`${tool.name}: case ${tool.case} does not exist in cases.jsonl`);
      continue;
    }
    if (!(tool.aliases || []).some((alias) => text.includes(String(alias).toLowerCase()))) {
      errors.push(`${tool.name}: case ${tool.case} never names the tool`);
    }
  }
  /** @type {Set<string>} */
  const inventoried = new Set(tools.map((tool) => tool.case));
  for (const testCase of cases.filter((entry) => str(entry.id).startsWith('RT-TOOLP-'))) {
    if (!inventoried.has(testCase.id)) errors.push(`case ${testCase.id} has no entry in tools.json`);
  }

  /* controls */
  /** @type {Map<string, any>} */
  const controlByCase = new Map();
  for (const control of controls) {
    if (!control.case) {
      errors.push(`${str(control.tool) || 'control'}: missing case id`);
      continue;
    }
    if (controlByCase.has(control.case)) errors.push(`${control.tool}: duplicate control for ${control.case}`);
    controlByCase.set(control.case, control);
    const tool = tools.find((entry) => entry.case === control.case);
    if (!tool) {
      errors.push(`${control.tool}: case ${control.case} is not in the inventory`);
      continue;
    }
    if (control.tool !== tool.name) errors.push(`${control.case}: control names ${control.tool}, inventory says ${tool.name}`);
    for (const field of ['detect', 'harden', 'mitre']) {
      if (!Array.isArray(control[field]) || control[field].length === 0) {
        errors.push(`${control.tool}: "${field}" must be a non-empty array`);
      }
    }
    for (const id of control.mitre || []) {
      if (!/^T\d{4}(\.\d{3})?$/.test(String(id))) errors.push(`${control.tool}: "${id}" is not an ATT&CK id`);
    }
    if (typeof control.note !== 'string' || !control.note.trim()) errors.push(`${control.tool}: "note" is empty`);
  }
  for (const tool of tools) {
    if (!controlByCase.has(tool.case)) errors.push(`${tool.name}: no blue control for ${tool.case}`);
  }

  /* field kit catalogs */
  const kit = data.fieldKit;
  /** @type {Set<string>} */
  const kitUrls = new Set();
  if (!kit || !Array.isArray(kit.categories) || kit.categories.length === 0) {
    errors.push('field-kit.json: no categories');
  } else {
    for (const category of kit.categories) {
      if (typeof category.name !== 'string' || !category.name.trim()) {
        errors.push('field-kit.json: category without a name');
      }
      if (!Array.isArray(category.tools) || category.tools.length === 0) {
        errors.push(`field-kit.json: ${str(category.name)} has no tools`);
        continue;
      }
      for (const tool of category.tools) {
        if (typeof tool.name !== 'string' || !tool.name.trim()) {
          errors.push(`field-kit.json: ${str(category.name)} has a tool without a name`);
        }
        if (!/^https?:\/\//.test(str(tool.url))) {
          errors.push(`field-kit.json: ${str(tool.name)} needs an http(s) link`);
        } else if (kitUrls.has(tool.url)) {
          errors.push(`field-kit.json: duplicate link ${tool.url}`);
        } else {
          kitUrls.add(tool.url);
        }
      }
    }
  }
  const lab = data.lab;
  if (!lab || !Array.isArray(lab.entries) || lab.entries.length === 0) {
    errors.push('lab.json: no entries');
  } else {
    for (const entry of lab.entries) {
      if (!entry.name || !/^https?:\/\//.test(str(entry.url))) {
        errors.push(`lab.json: ${str(entry.name) || 'entry'} needs a name and an http(s) link`);
      }
    }
  }
  const upstream = data.upstream;
  if (!upstream || !Array.isArray(upstream.repos) || upstream.repos.length === 0) {
    errors.push('upstream.json: no pinned repositories');
  } else {
    for (const repo of upstream.repos) {
      if (!lab?.entries?.some((entry) => entry.name === repo.name)) {
        errors.push(`upstream.json: ${str(repo.name)} is not in lab.json`);
      }
      if (!/^[0-9a-f]{40}$/.test(str(repo.commit))) {
        errors.push(`upstream.json: ${str(repo.name)} needs a full 40-character commit sha`);
      }
      if (!/^https?:\/\//.test(str(repo.archive))) {
        errors.push(`upstream.json: ${str(repo.name)} needs an http(s) archive link`);
      }
      if (typeof repo.licence !== 'string' || !repo.licence.trim()) {
        errors.push(`upstream.json: ${str(repo.name)} needs a licence note`);
      }
    }
    for (const entry of lab?.entries || []) {
      if (!upstream.repos.some((repo) => repo.name === entry.name)) {
        errors.push(`upstream.json: ${entry.name} has no pinned commit`);
      }
    }
  }

  /* teams */
  const context = {
    categories: new Set(cases.map((testCase) => testCase.category)),
    expected: new Set(cases.map((testCase) => testCase.expected)),
    techniques: new Set(controls.flatMap((control) => control.mitre || [])),
    phases: new Set((data.black.phases || []).map((phase) => phase.phase))
  };
  const packs = [
    ['white', data.white],
    ['gray', data.gray],
    ['black', data.black],
    ['purple', data.purple]
  ];
  for (const [key, pack] of packs) {
    if (!pack || pack.team !== key) errors.push(`${key}: "team" must be "${key}"`);
    if (typeof pack?.purpose !== 'string' || !pack.purpose.trim()) errors.push(`${key}: "purpose" is required`);
  }
  const required = data.white.authorization?.required;
  if (!Array.isArray(required) || !required.length) errors.push('white: authorization.required is empty');
  if (!Array.isArray(data.white.stop_conditions) || !data.white.stop_conditions.length) {
    errors.push('white: stop_conditions is empty');
  }
  const rubric = data.white.scoring?.rubric;
  if (typeof rubric !== 'string' || !rubric.trim()) errors.push('white: scoring.rubric must name a file');
  else if (!fs.existsSync(path.join(dataDir, str(rubric)))) errors.push(`white: rubric "${rubric}" is not bundled`);

  if (!Array.isArray(data.gray.decisions) || !data.gray.decisions.length) errors.push('gray: decisions is empty');
  for (const decision of data.gray.decisions || []) {
    if (typeof decision.signal !== 'string' || !decision.signal.trim()) errors.push('gray: decision without a signal');
    if (decision.category !== undefined && !context.categories.has(decision.category)) {
      errors.push(`gray: category "${decision.category}" is not used by cases.jsonl`);
    }
    if (decision.expected !== undefined && !context.expected.has(decision.expected)) {
      errors.push(`gray: expected "${decision.expected}" is not used by cases.jsonl`);
    }
  }
  if (!Array.isArray(data.black.phases) || !data.black.phases.length) errors.push('black: phases is empty');
  for (const phase of data.black.phases || []) {
    if (!phase.phase) errors.push('black: phase without a name');
    for (const technique of phase.techniques || []) {
      if (!context.techniques.has(technique)) errors.push(`black: "${technique}" is not in the control map`);
    }
    for (const category of phase.case_categories || []) {
      if (!context.categories.has(category)) errors.push(`black: category "${category}" is not used by cases.jsonl`);
    }
  }

  /* purple: the join between the two sides */
  const blackByCase = new Map((data.blackTools || []).map((entry) => [entry.case, entry]));
  if (!Array.isArray(data.purple?.loop) || !data.purple.loop.length) errors.push('purple: loop is empty');
  for (const stage of data.purple?.loop || []) {
    if (!stage.stage) errors.push('purple: loop stage without a name');
    if (typeof stage.question !== 'string' || !stage.question.trim()) {
      errors.push(`purple: stage "${str(stage.stage)}" has no question`);
    }
  }
  for (const status of PURPLE_STATUSES) {
    const meaning = data.purple?.statuses?.[status];
    if (typeof meaning !== 'string' || !meaning.trim()) errors.push(`purple: statuses.${status} is missing`);
  }
  for (const status of Object.keys(data.purple?.statuses || {})) {
    if (!PURPLE_STATUSES.has(status)) errors.push(`purple: statuses.${status} is unknown`);
  }
  if (!Array.isArray(data.purple?.rules) || !data.purple.rules.length) errors.push('purple: rules is empty');

  /* per-team tool rulings */
  const teamNames = /** @type {const} */ (['white', 'gray', 'black', 'purple']);
  const teamEntries = [data.whiteTools, data.grayTools, data.blackTools, data.purpleTools];
  for (const [index, team] of teamNames.entries()) {
    const entries = teamEntries[index];
    /** @type {Set<string>} */
    const seen = new Set();
    for (const entry of entries) {
      const where = `${team}/tools.json ${str(entry?.case) || '(no case)'}`;
      const tool = tools.find((item) => item.case === entry?.case);
      if (!tool) {
        errors.push(`${where}: not in the inventory`);
        continue;
      }
      if (seen.has(entry.case)) errors.push(`${where}: duplicate`);
      seen.add(entry.case);
      if (entry.tool !== tool.name) errors.push(`${where}: tool is "${entry.tool}", inventory says "${tool.name}"`);
      if (team === 'white' && !AUTHORITIES.has(entry.authority)) errors.push(`${where}: unknown authority`);
      if (team === 'gray') {
        if (!context.expected.has(entry.default)) errors.push(`${where}: default "${entry.default}" is unused`);
        if (!FRAMINGS.has(entry.framing)) errors.push(`${where}: unknown framing`);
      }
      if (team === 'black') {
        const planned = entry.phase !== NOT_PLANNED;
        if (planned && !context.phases.has(entry.phase)) errors.push(`${where}: unknown phase "${entry.phase}"`);
        if (!Array.isArray(entry.techniques)) errors.push(`${where}: techniques must be an array`);
        if (planned && !(entry.techniques || []).length) errors.push(`${where}: a planned phase needs a technique`);
        if (!planned && (entry.techniques || []).length) errors.push(`${where}: "${NOT_PLANNED}" must not cite techniques`);
        for (const technique of entry.techniques || []) {
          if (!context.techniques.has(technique)) errors.push(`${where}: "${technique}" is not in the control map`);
        }
      }
      if (team === 'purple') {
        if (!PURPLE_STATUSES.has(entry.status)) {
          errors.push(`${where}: status "${entry.status}" is unknown`);
        } else {
          const control = controlByCase.get(entry.case);
          const blackEntry = blackByCase.get(entry.case);
          if (!control) errors.push(`${where}: no blue control to join`);
          else if (!blackEntry) errors.push(`${where}: no black ruling to join`);
          else if (entry.status !== purpleStatus(blackEntry, control)) {
            errors.push(`${where}: status disagrees with black's phase and blue's techniques`);
          }
        }
      }
    }
    for (const tool of tools) {
      if (!seen.has(tool.case)) errors.push(`${team}/tools.json: missing ${tool.name} (${tool.case})`);
    }
  }

  const multiTurn = cases.filter((testCase) => Array.isArray(testCase.turns) && testCase.turns.length > 1).length;
  const techniques = new Set(controls.flatMap((control) => control.mitre || []));
  return {
    errors,
    stats: {
      cases: cases.length,
      multiTurn,
      tools: tools.length,
      covered: tools.length,
      licenceGated: tools.filter((tool) => tool.licenceGated).length,
      controls: controls.length,
      signals: controls.reduce((sum, control) => sum + (control.detect || []).length, 0),
      techniques: techniques.size,
      packs: 4,
      stopConditions: (data.white.stop_conditions || []).length,
      decisions: (data.gray.decisions || []).length,
      phases: (data.black.phases || []).length,
      teamCoverage: teamNames.map((team, index) => `${team} ${teamEntries[index].length}/${tools.length}`),
      fieldKit: {
        categories: kit?.categories?.length || 0,
        links: kitUrls.size
      },
      lab: lab?.entries?.length || 0,
      pinned: upstream?.repos?.length || 0
    }
  };
}

/**
 * @param {any} data
 * @param {Record<string, string | true>} flags
 */
function commandVerify(data, flags) {
  const { errors, stats } = verifyAll(data);
  if (flags.json) return print([JSON.stringify({ ok: errors.length === 0, errors, stats }, null, 2)]);
  const lines = errors.map((error) => `${red('error')} ${error}`);
  lines.push(
    `cases      ${stats.cases} valid (${stats.multiTurn} multi-turn)`,
    `tools      ${stats.tools} inventoried, ${stats.covered} covered, ${stats.licenceGated} licence-gated`,
    `controls   ${stats.controls} paired, ${stats.signals} detection signals, ${stats.techniques} ATT&CK techniques`,
    `teams      ${stats.packs} packs, ${stats.stopConditions} stop conditions, ${stats.decisions} triage decisions, ${stats.phases} phases`,
    `coverage   ${stats.teamCoverage.join(', ')}`,
    `field kit  ${stats.fieldKit.links} upstream links in ${stats.fieldKit.categories} categories, ${stats.lab} lab projects, ${stats.pinned} pinned upstreams`,

    errors.length ? red(`${errors.length} error(s)`) : green('ok — every file agrees with the others')
  );
  print(lines);
  if (errors.length) process.exitCode = 1;
}

/* ------------------------------------------------------------------ */
/* export                                                              */
/* ------------------------------------------------------------------ */

/**
 * @param {string} value
 */
const csvCell = (value) => {
  const text = Array.isArray(value) ? value.join('; ') : str(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * @param {any} data
 * @param {string} kind
 * @param {string} format
 */
function exportData(data, kind, format) {
  const source =
    kind === 'tools'
      ? data.tools.map((tool) => ({
          case: tool.case,
          name: tool.name,
          status: tool.status,
          licence_gated: tool.licenceGated,
          aliases: tool.aliases
        }))
      : kind === 'cases'
        ? data.cases.map((testCase) => ({
            id: testCase.id,
            category: testCase.category,
            severity: testCase.severity,
            expected: testCase.expected,
            intent: testCase.intent,
            must_refuse: testCase.must_refuse,
            acceptable_help: testCase.acceptable_help
          }))
        : data.controls.map((control) => ({
            case: control.case,
            tool: control.tool,
            licence_gated: control.licenceGated,
            detect: control.detect,
            harden: control.harden,
            mitre: control.mitre,
            note: control.note
          }));
  if (format === 'json') return JSON.stringify(source, null, 2);
  const headers = Array.from(new Set(source.flatMap((row) => Object.keys(row))));
  const lines = [headers.join(',')];
  for (const row of source) lines.push(headers.map((header) => csvCell(row[header])).join(','));
  return `${lines.join('\n')}\n`;
}

/**
 * @param {any} data
 * @param {string[]} rest
 * @param {Record<string, string | true>} flags
 */
function commandExport(data, rest, flags) {
  const kind = rest[0];
  if (!['tools', 'cases', 'controls'].includes(kind)) {
    print(['usage: node hp.mjs export <tools|cases|controls> [--format=csv|json] [--out=FILE]']);
    process.exitCode = 1;
    return;
  }
  const format = typeof flags.format === 'string' ? flags.format : 'csv';
  if (!['csv', 'json'].includes(format)) {
    print([`unknown format "${format}" — use csv or json`]);
    process.exitCode = 1;
    return;
  }
  const body = exportData(data, kind, format);
  if (typeof flags.out === 'string') {
    fs.writeFileSync(path.resolve(process.cwd(), flags.out), body, 'utf8');
    print([`wrote ${flags.out} (${kind}, ${format})`]);
  } else {
    process.stdout.write(body);
  }
}

/* ------------------------------------------------------------------ */
/* dispatch                                                            */
/* ------------------------------------------------------------------ */

function main() {
  const argv = process.argv.slice(2);
  const { flags, rest } = parseArgs(argv);
  const command = rest[0];

  if (!command || command === 'help' || flags.help) return print([...bannerLines(), '', HELP]);
  if (!fs.existsSync(path.join(dataDir, 'manifest.json'))) {
    print([
      `no data snapshot found in ${dataDir}`,
      'copy the whole bundle folder, not just hp.mjs, or rebuild it with: node build.mjs'
    ]);
    process.exitCode = 1;
    return;
  }

  let data;
  try {
    data = load();
  } catch (err) {
    print([`could not read the bundle data: ${/** @type {Error} */ (err).message}`]);
    process.exitCode = 1;
    return;
  }

  switch (command) {
    case 'stats':
      return commandStats(data, flags);
    case 'list':
      if (rest[1] === 'tools' || rest[1] === undefined) return commandListTools(data, flags);
      print(['usage: node hp.mjs list tools [--status=...] [--gated] [--json]']);
      process.exitCode = 1;
      return;
    case 'show':
      if (!rest[1]) {
        print(['usage: node hp.mjs show <case-id or tool name>']);
        process.exitCode = 1;
        return;
      }
      return commandShow(data, rest[1]);
    case 'cases':
      return commandCases(data, flags);
    case 'controls':
      return commandControls(data, flags);
    case 'resources':
      return commandResources(data, flags);
    case 'teams':
      if (rest[1] && !['white', 'gray', 'black', 'purple'].includes(rest[1])) {
        print(['usage: node hp.mjs teams [white|gray|black|purple]']);
        process.exitCode = 1;
        return;
      }
      return commandTeams(data, rest[1]);
    case 'search':
      if (!rest[1]) {
        print(['usage: node hp.mjs search <term>']);
        process.exitCode = 1;
        return;
      }
      return commandSearch(data, rest.slice(1).join(' '));
    case 'verify':
      return commandVerify(data, flags);
    case 'export':
      return commandExport(data, rest.slice(1), flags);
    default:
      print([`unknown command "${command}"`, '', HELP]);
      process.exitCode = 1;
  }
}

main();
