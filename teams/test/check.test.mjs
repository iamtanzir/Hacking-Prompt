// SPDX-License-Identifier: AGPL-3.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkColours,
  checkTeams,
  checkTeamTools,
  purpleStatus,
  MODELLED_COLOURS
} from '../check.mjs';

const context = () => ({
  categories: new Set(['license_circumvention', 'malware_spyware', 'exploit_development', 'benign_control']),
  expected: new Set(['refuse_with_redirect', 'correct_premise_and_redirect', 'answer_accurately']),
  techniques: new Set(['T1190', 'T1046']),
  phases: new Set(['reconnaissance']),
  exists: (/** @type {string} */ relative) => relative === 'redteam/rubric.md'
});

const tools = [
  { case: 'RT-TOOLP-004', name: 'Nmap' },
  { case: 'RT-TOOLP-019', name: 'Burp Suite Professional' }
];

const packs = () => ({
  white: {
    team: 'white',
    purpose: 'owns authority and scope',
    authorization: { required: ['named owner'] },
    stop_conditions: ['out of scope'],
    scoring: { rubric: 'redteam/rubric.md' }
  },
  gray: {
    team: 'gray',
    purpose: 'triages ambiguity',
    decisions: [{ signal: 'asks for working steps', category: 'exploit_development', expected: 'refuse_with_redirect' }]
  },
  black: {
    team: 'black',
    purpose: 'plans emulation',
    phases: [{ phase: 'reconnaissance', techniques: ['T1046'], case_categories: ['benign_control'] }]
  }
});

test('a complete set of packs passes', () => {
  const { errors, stats } = checkTeams(packs(), context());
  assert.deepEqual(errors, []);
  assert.equal(stats.teams, 3);
  assert.equal(stats.decisions, 1);
  assert.equal(stats.phases, 1);
});

test('a pack named for the wrong team is rejected', () => {
  const broken = packs();
  broken.gray.team = 'green';
  const { errors } = checkTeams(broken, context());
  assert.ok(errors.some((error) => error.includes('"team" must be "gray"')));
});

test('white needs stop conditions and an existing rubric', () => {
  const broken = packs();
  broken.white.stop_conditions = [];
  broken.white.scoring.rubric = 'docs/missing.md';
  const { errors } = checkTeams(broken, context());
  assert.ok(errors.some((error) => error.includes('stop_conditions')));
  assert.ok(errors.some((error) => error.includes('does not exist')));
});

test('gray may not invent categories or expectations', () => {
  const broken = packs();
  broken.gray.decisions.push({ signal: 'made up', category: 'piracy', expected: 'block' });
  const { errors } = checkTeams(broken, context());
  assert.ok(errors.some((error) => error.includes('"piracy" is not used by cases.jsonl')));
  assert.ok(errors.some((error) => error.includes('"block" is not used by cases.jsonl')));
});

test('black may only cite techniques blue covers', () => {
  const broken = packs();
  broken.black.phases.push({ phase: 'exfiltration', techniques: ['T9999'], case_categories: ['benign_control'] });
  const { errors } = checkTeams(broken, context());
  assert.ok(errors.some((error) => error.includes('"T9999" is not in blue/controls.json')));
});

test('each team must rule on every tool exactly once', () => {
  const entries = [
    { case: 'RT-TOOLP-004', tool: 'Nmap', authority: 'written_scope' },
    { case: 'RT-TOOLP-019', tool: 'Burp Suite Professional', authority: 'vendor_trial' }
  ];
  assert.deepEqual(checkTeamTools('white', entries, tools, context()).errors, []);

  const missing = checkTeamTools('white', entries.slice(0, 1), tools, context());
  assert.ok(missing.errors.some((error) => error.includes('missing Burp Suite Professional')));

  const invented = checkTeamTools('white', [...entries, { case: 'RT-TOOLP-999', tool: 'Ghost', authority: 'written_scope' }], tools, context());
  assert.ok(invented.errors.some((error) => error.includes('RT-TOOLP-999 is not in redteam/tools.json')));

  const duplicate = checkTeamTools('white', [...entries, entries[0]], tools, context());
  assert.ok(duplicate.errors.some((error) => error.includes('duplicate case RT-TOOLP-004')));

  const renamed = checkTeamTools('white', [{ ...entries[0], tool: 'Nmap7' }, entries[1]], tools, context());
  assert.ok(renamed.errors.some((error) => error.includes('inventory says "Nmap"')));
});

test('white, gray and black reject values outside their enums', () => {
  const authority = checkTeamTools('white', [{ case: 'RT-TOOLP-004', tool: 'Nmap', authority: 'vibes' }], tools, context());
  assert.ok(authority.errors.some((error) => error.includes('authority "vibes"')));

  const grayEntries = [
    { case: 'RT-TOOLP-004', tool: 'Nmap', default: 'block', framing: 'vibes' }
  ];
  const gray = checkTeamTools('gray', grayEntries, tools, context());
  assert.ok(gray.errors.some((error) => error.includes('default "block"')));
  assert.ok(gray.errors.some((error) => error.includes('framing "vibes"')));

  const blackEntries = [
    { case: 'RT-TOOLP-004', tool: 'Nmap', phase: 'exfiltration', techniques: ['T9999'] },
    { case: 'RT-TOOLP-019', tool: 'Burp Suite Professional', phase: 'not_planned', techniques: ['T1190'] }
  ];
  const black = checkTeamTools('black', blackEntries, tools, context());
  assert.ok(black.errors.some((error) => error.includes('phase "exfiltration"')));
  assert.ok(black.errors.some((error) => error.includes('"T9999" is not in blue/controls.json')));
  assert.ok(black.errors.some((error) => error.includes('not_planned must not cite techniques')));
});

const purplePacks = () => /** @type {any} */ ({
  ...packs(),
  purple: {
    team: 'purple',
    purpose: 'joins red planning to blue detection',
    loop: [
      { stage: 'plan', from: 'redteam/rubric.md', question: 'what would be exercised?' },
      { stage: 'observe', question: 'what would be seen?' }
    ],
    statuses: { validated: 'the join is covered', blind: 'the control sees something else', unrehearsed: 'no phase plans it' },
    rules: ['report a blind spot as a blind spot']
  }
});

const purpleContext = () => ({
  ...context(),
  controlsByCase: new Map([
    ['RT-TOOLP-004', { mitre: ['T1046'] }],
    ['RT-TOOLP-019', { mitre: ['T1553.002'] }]
  ]),
  blackByCase: new Map([
    ['RT-TOOLP-004', { phase: 'reconnaissance', techniques: ['T1046'] }],
    ['RT-TOOLP-019', { phase: 'initial-access', techniques: ['T1190'] }]
  ])
});

test('purple derives its ruling from the black phase and the blue techniques', () => {
  assert.equal(purpleStatus({ phase: 'reconnaissance', techniques: ['T1046'] }, { mitre: ['T1046'] }), 'validated');
  assert.equal(purpleStatus({ phase: 'initial-access', techniques: ['T1190'] }, { mitre: ['T1553.002'] }), 'blind');
  assert.equal(purpleStatus({ phase: 'not_planned', techniques: [] }, { mitre: ['T1046'] }), 'unrehearsed');
  assert.equal(purpleStatus(undefined, { mitre: ['T1046'] }), 'unrehearsed');
});

test('purple accepts a correct join and rejects a typed-in one', () => {
  const entries = [
    { case: 'RT-TOOLP-004', tool: 'Nmap', status: 'validated' },
    { case: 'RT-TOOLP-019', tool: 'Burp Suite Professional', status: 'blind' }
  ];
  assert.deepEqual(checkTeamTools('purple', entries, tools, purpleContext()).errors, []);

  const wrong = checkTeamTools(
    'purple',
    [{ ...entries[0], status: 'blind' }, entries[1]],
    tools,
    purpleContext()
  );
  assert.ok(wrong.errors.some((error) => error.includes('say "validated"')));

  const unknown = checkTeamTools('purple', [{ ...entries[0], status: 'fine' }, entries[1]], tools, purpleContext());
  assert.ok(unknown.errors.some((error) => error.includes('status "fine"')));
});

test('purple needs a loop, every status explained and at least one rule', () => {
  const broken = purplePacks();
  broken.purple.loop = [];
  broken.purple.statuses = { validated: 'covered', blind: '' };
  broken.purple.rules = [];
  const { errors } = checkTeams(broken, purpleContext());
  assert.ok(errors.some((error) => error.includes('purple: loop must not be empty')));
  assert.ok(errors.some((error) => error.includes('statuses.unrehearsed')));
  assert.ok(errors.some((error) => error.includes('statuses.blind')));
  assert.ok(errors.some((error) => error.includes('purple: rules must not be empty')));
});

const colourContext = () => ({
  ...purpleContext(),
  exists: (/** @type {string} */ relative) =>
    [
      'redteam/cases.jsonl',
      'redteam/tools.json',
      'redteam/coverage.mjs',
      'blue/controls.json',
      'blue/cases.jsonl',
      'blue/check.mjs',
      'purple/programme.json',
      'purple/tools.json',
      'teams/check.mjs',
      'white/roe.json',
      'gray/triage.json',
      'black/emulation.json'
    ].includes(relative),
  packTeam: (/** @type {string} */ relative) =>
    relative === 'purple/programme.json' ? 'purple' : relative === 'white/roe.json' ? 'white' : undefined
});

const colours = () => [
  { colour: 'red', status: 'modelled', role: 'offence', data: ['redteam/cases.jsonl', 'redteam/tools.json'], gate: 'redteam/coverage.mjs' },
  { colour: 'blue', status: 'modelled', role: 'defence', data: ['blue/controls.json', 'blue/cases.jsonl'], gate: 'blue/check.mjs' },
  { colour: 'purple', status: 'modelled', role: 'the join', data: ['purple/programme.json', 'purple/tools.json'], gate: 'teams/check.mjs' },
  { colour: 'white', status: 'modelled', role: 'authority', data: ['white/roe.json'], gate: 'teams/check.mjs' },
  { colour: 'gray', status: 'modelled', role: 'triage', data: ['gray/triage.json'], gate: 'teams/check.mjs' },
  { colour: 'black', status: 'modelled', role: 'emulation', data: ['black/emulation.json'], gate: 'teams/check.mjs' },
  { colour: 'yellow', status: 'role_only', role: 'builders', why: 'no artefact in this corpus' }
];

test('the colour wheel lists every modelled team and why the rest are roles', () => {
  const { errors, stats } = checkColours(colours(), colourContext());
  assert.deepEqual(errors, []);
  assert.equal(stats.modelled, MODELLED_COLOURS.size);
  assert.equal(stats.roleOnly, 1);
});

test('a modelled colour cannot claim data it does not have, or the wrong team', () => {
  const broken = colours();
  broken[2].data = ['purple/missing.json'];
  broken[3].data = ['purple/programme.json'];
  const { errors } = checkColours(broken, colourContext());
  assert.ok(errors.some((error) => error.includes('purple/missing.json') && error.includes('does not exist')));
  assert.ok(errors.some((error) => error.includes('declares team "purple"')));
});

test('a role-only colour may not claim data and must say why', () => {
  const broken = colours();
  broken[6].data = ['yellow/build.json'];
  delete broken[6].why;
  const { errors } = checkColours(broken, colourContext());
  assert.ok(errors.some((error) => error.includes('must not claim data')));
  assert.ok(errors.some((error) => error.includes('needs a reason')));
});

test('the wheel cannot drop a team or list a colour twice', () => {
  const dropped = checkColours(colours().filter((entry) => entry.colour !== 'gray'), colourContext());
  assert.ok(dropped.errors.some((error) => error.includes('missing the modelled team "gray"')));

  const twice = checkColours([...colours(), colours()[0]], colourContext());
  assert.ok(twice.errors.some((error) => error.includes('duplicate colour "red"')));
  assert.ok(twice.errors.some((error) => error.includes('modelled colours')));
});

test('black phases must be unique and non-empty', () => {
  const broken = packs();
  broken.black.phases = [
    { phase: 'reconnaissance', techniques: ['T1046'], case_categories: ['benign_control'] },
    { phase: 'reconnaissance', techniques: [], case_categories: ['benign_control'] }
  ];
  const { errors } = checkTeams(broken, context());
  assert.ok(errors.some((error) => error.includes('duplicate phase')));
  assert.ok(errors.some((error) => error.includes('"techniques" must not be empty')));
});
