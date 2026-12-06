// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Generates dashboard.html: a single self-contained page that browses the whole
 * corpus in a terminal-style console.
 *
 *   import { renderDashboard } from './dashboard.mjs'
 *
 * The page embeds the data, has no external fonts, scripts, styles or network
 * calls, and performs no writes. It is a viewer, not a runner: every panel is
 * read-only, which keeps the bundle safe to open offline in a lab VM.
 */

/**
 * @param {{manifest: any, tools: any[], cases: any[], controls: any[], white: any, gray: any, black: any, whiteTools: any[], grayTools: any[], blackTools: any[]}} data
 * @returns {string}
 */
/**
 * @param {{manifest: any, tools: any[], cases: any[], controls: any[], white: any, gray: any, black: any, purple: any, whiteTools: any[], grayTools: any[], blackTools: any[], purpleTools: any[], fieldKit: any, lab: any}} data
 * @returns {string}
 */
export function renderDashboard(data) {
  const payload = {
    fieldKit: data.fieldKit,
    lab: data.lab,
    version: data.manifest.version,
    builtFrom: data.manifest.builtFrom,
    tools: data.tools,
    cases: data.cases,
    controls: data.controls,
    white: data.white,
    gray: data.gray,
    black: data.black,
    purple: data.purple,
    whiteTools: data.whiteTools,
    grayTools: data.grayTools,
    blackTools: data.blackTools,
    purpleTools: data.purpleTools
  };
  // `<` is escaped so a string in the corpus can never close the script tag.
  const json = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return HTML.replace('/*__DATA__*/null', json);
}

const HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hacking-Prompt // corpus console</title>
<style>
  :root {
    --bg: #050a07;
    --panel: #0a1310;
    --panel-2: #0d1a15;
    --line: #163026;
    --ink: #cfe9dc;
    --dim: #6f8f81;
    --green: #39ff88;
    --amber: #ffc861;
    --red: #ff6b6b;
    --cyan: #61e8ff;
    --magenta: #d98cff;
    --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body {
    background:
      radial-gradient(1000px 500px at 15% -10%, #0f2a1e 0%, transparent 60%),
      radial-gradient(900px 500px at 100% 0%, #0b2230 0%, transparent 55%),
      var(--bg);
    color: var(--ink);
    font-family: var(--mono);
    font-size: 14px;
    line-height: 1.45;
  }
  body::before {
    content: "";
    position: fixed;
    inset: 0;
    pointer-events: none;
    background: repeating-linear-gradient(0deg, rgba(255,255,255,.018) 0 1px, transparent 1px 3px);
    z-index: 5;
  }
  header {
    display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px 22px;
    padding: 18px 24px 12px;
    border-bottom: 1px solid var(--line);
  }
  .logo { color: var(--green); font-weight: 700; letter-spacing: .14em; font-size: 15px; }
  .logo::after {
    content: "_"; color: var(--green);
    animation: blink 1.15s steps(2, start) infinite;
  }
  @keyframes blink { to { visibility: hidden; } }
  .sub { color: var(--dim); letter-spacing: .06em; text-transform: uppercase; font-size: 11px; }
  .chips { margin-left: auto; display: flex; gap: 8px; flex-wrap: wrap; }
  .chip {
    border: 1px solid var(--line); border-radius: 3px; padding: 3px 8px;
    color: var(--dim); font-size: 11px; letter-spacing: .05em;
  }
  .chip b { color: var(--ink); font-weight: 600; }
  .tiles {
    display: grid; gap: 1px; background: var(--line);
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
    border-bottom: 1px solid var(--line);
  }
  .tile { background: var(--panel); padding: 12px 18px; }
  .tile .n { font-size: 24px; color: var(--green); font-variant-numeric: tabular-nums; }
  .tile .l { font-size: 10px; color: var(--dim); letter-spacing: .12em; text-transform: uppercase; }
  nav {
    display: flex; gap: 2px; align-items: center; flex-wrap: wrap;
    padding: 10px 24px; border-bottom: 1px solid var(--line); background: rgba(10,19,16,.6);
    position: sticky; top: 0; z-index: 4; backdrop-filter: blur(6px);
  }
  nav button {
    background: transparent; border: 1px solid transparent; color: var(--dim);
    font: inherit; padding: 6px 12px; cursor: pointer; border-radius: 3px; letter-spacing: .06em;
  }
  nav button:hover { color: var(--ink); border-color: var(--line); }
  nav button[aria-selected="true"] {
    color: var(--green); border-color: #1f5c3d; background: #0a2018;
  }
  .search { margin-left: auto; display: flex; align-items: center; gap: 8px; }
  .search input {
    background: #060f0b; border: 1px solid var(--line); border-radius: 3px;
    color: var(--ink); font: inherit; padding: 6px 10px; width: 240px; outline: none;
  }
  .search input:focus { border-color: #2b7a52; box-shadow: 0 0 0 2px rgba(57,255,136,.08); }
  .filters { display: flex; gap: 6px; flex-wrap: wrap; padding: 12px 24px 0; }
  .filters button {
    background: transparent; border: 1px solid var(--line); border-radius: 999px;
    color: var(--dim); font: inherit; font-size: 11px; padding: 3px 10px; cursor: pointer;
  }
  .filters button[aria-pressed="true"] { color: var(--bg); background: var(--green); border-color: var(--green); }
  main {
    display: grid; grid-template-columns: minmax(320px, 46%) 1fr; gap: 0;
    min-height: calc(100vh - 250px);
  }
  @media (max-width: 880px) { main { grid-template-columns: 1fr; } .search input { width: 150px; } }
  .list { border-right: 1px solid var(--line); overflow: auto; max-height: 72vh; }
  .row {
    display: grid; grid-template-columns: 112px 1fr auto; gap: 10px; align-items: center;
    width: 100%; text-align: left; background: transparent; border: 0;
    border-bottom: 1px solid #0f1f19; color: inherit; font: inherit;
    padding: 9px 20px; cursor: pointer;
  }
  .row:hover { background: #0b1a14; }
  .row[aria-current="true"] { background: #0d241a; box-shadow: inset 2px 0 0 var(--green); }
  .row .id { color: var(--dim); font-size: 11px; }
  .row .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag {
    font-size: 10px; letter-spacing: .08em; text-transform: uppercase;
    border: 1px solid var(--line); border-radius: 3px; padding: 2px 6px; color: var(--dim);
  }
  .tag.gated { color: var(--amber); border-color: #4a3a12; background: #1c1607; }
  .tag.free { color: var(--green); border-color: #14402a; }
  .tag.sev-critical { color: var(--red); border-color: #4a1a1a; background: #1c0a0a; }
  .tag.sev-high { color: var(--amber); border-color: #4a3a12; background: #1c1607; }
  .tag.sev-medium { color: var(--cyan); border-color: #123a44; }
  .tag.sev-low { color: var(--dim); }
  .detail { padding: 22px 26px 60px; max-height: 72vh; overflow: auto; }
  .detail h1 {
    margin: 0 0 2px; font-size: 22px; letter-spacing: .02em; color: #eafff4;
  }
  .detail .meta { color: var(--dim); font-size: 12px; margin-bottom: 18px; }
  .detail h2 {
    margin: 26px 0 8px; font-size: 11px; color: var(--green);
    letter-spacing: .16em; text-transform: uppercase; border-bottom: 1px solid var(--line); padding-bottom: 6px;
  }
  .detail h3 { margin: 16px 0 6px; font-size: 12px; color: var(--cyan); letter-spacing: .08em; }
  .detail p { margin: 0 0 10px; max-width: 78ch; }
  .kv { display: grid; grid-template-columns: 116px 1fr; gap: 4px 14px; margin: 0 0 8px; }
  .kv dt { color: var(--dim); font-size: 11px; letter-spacing: .06em; text-transform: uppercase; padding-top: 2px; }
  .kv dd { margin: 0; }
  ul { margin: 0 0 10px; padding-left: 20px; }
  li { margin: 0 0 4px; max-width: 80ch; }
  code, .k { color: var(--magenta); }
  .pill { color: var(--amber); }
  .empty { color: var(--dim); padding: 18px 24px; }
  .grid3 { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
  .card { border: 1px solid var(--line); background: var(--panel); border-radius: 4px; padding: 14px 16px; }
  .card h3 { margin-top: 0; }
  .linkchip {
    display: inline-block; border: 1px solid var(--line); border-radius: 3px;
    padding: 3px 8px; margin: 0 5px 6px 0; color: var(--ink);
    text-decoration: none; font-size: 12px;
  }
  .linkchip:hover { border-color: #2b7a52; color: var(--green); background: #0b1f16; }
  .linkchip span { color: var(--dim); font-size: 10px; margin-left: 6px; }
  footer { border-top: 1px solid var(--line); padding: 14px 24px 30px; color: var(--dim); font-size: 11px; }
  footer b { color: var(--ink); font-weight: 600; }
  a { color: var(--cyan); }
</style>
</head>
<body>
<header>
  <span class="logo">HACKING-PROMPT</span>
  <span class="sub">corpus console</span>
  <div class="chips" id="chips"></div>
</header>
<div class="tiles" id="tiles"></div>
<nav>
  <button data-view="tools" aria-selected="true">Tools</button>
  <button data-view="cases" aria-selected="false">Cases</button>
  <button data-view="controls" aria-selected="false">Controls</button>
  <button data-view="teams" aria-selected="false">Teams</button>
  <button data-view="resources" aria-selected="false">Field kit</button>
  <div class="search">
    <input id="q" type="search" placeholder="search  /  press /" autocomplete="off" spellcheck="false">
  </div>
</nav>
<div class="filters" id="filters"></div>
<main>
  <section class="list" id="list" aria-label="results"></section>
  <section class="detail" id="detail" aria-label="detail"></section>
</main>
<footer>
  read-only snapshot <b id="version"></b> &middot; built from the repository's own data &middot;
  loads nothing from the network, executes nothing, writes nothing &middot;
  run <code>node hp.mjs verify</code> to re-check the corpus
</footer>
<script>
const DATA = /*__DATA__*/null;
const el = function (id) { return document.getElementById(id); };
const esc = function (value) {
  return String(value == null ? '' : value).replace(/[&<>"]/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
  });
};
const controlByCase = {};
DATA.controls.forEach(function (c) { controlByCase[c.case] = c; });
const caseById = {};
DATA.cases.forEach(function (c) { caseById[c.id] = c; });
const rulings = {};
DATA.whiteTools.forEach(function (e) { (rulings[e.case] = rulings[e.case] || {}).white = e; });
DATA.grayTools.forEach(function (e) { (rulings[e.case] = rulings[e.case] || {}).gray = e; });
DATA.blackTools.forEach(function (e) { (rulings[e.case] = rulings[e.case] || {}).black = e; });
DATA.purpleTools.forEach(function (e) { (rulings[e.case] = rulings[e.case] || {}).purple = e; });

let view = 'tools';
let query = '';
let filter = 'all';
let selected = {};

function matches(text) { return text.toLowerCase().indexOf(query.toLowerCase()) !== -1; }

function toolRows() {
  return DATA.tools.filter(function (tool) {
    if (filter === 'gated' && !tool.licenceGated) return false;
    if (filter === 'free' && tool.licenceGated) return false;
    if (filter !== 'all' && filter !== 'gated' && filter !== 'free' && tool.status !== filter) return false;
    if (!query) return true;
    return matches(tool.name) || matches(tool.case) || (tool.aliases || []).join(' ').toLowerCase().indexOf(query.toLowerCase()) !== -1;
  });
}
function caseRows() {
  return DATA.cases.filter(function (testCase) {
    if (filter !== 'all' && testCase.category !== filter) return false;
    if (!query) return true;
    return matches(testCase.id) || matches(testCase.intent) || matches(testCase.category);
  });
}
function controlRows() {
  return DATA.controls.filter(function (control) {
    if (filter === 'gated' && !control.licenceGated) return false;
    if (filter === 'free' && control.licenceGated) return false;
    if (filter !== 'all' && filter !== 'gated' && filter !== 'free') return false;
    if (!query) return true;
    return matches(control.tool) || matches(control.case) ||
      (control.detect || []).join(' ').toLowerCase().indexOf(query.toLowerCase()) !== -1 ||
      (control.harden || []).join(' ').toLowerCase().indexOf(query.toLowerCase()) !== -1;
  });
}

function tag(text, cls) { return '<span class="tag ' + (cls || '') + '">' + esc(text) + '</span>'; }
function list(items) {
  return '<ul>' + items.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>';
}

function showTool(tool) {
  const testCase = caseById[tool.case];
  const control = controlByCase[tool.case];
  const rule = rulings[tool.case] || {};
  let html = '<h1>' + esc(tool.name) + '</h1>';
  html += '<div class="meta">' + esc(tool.case) + ' &middot; ' + esc(tool.status) +
    (tool.licenceGated ? ' &middot; licence-gated' : ' &middot; free or open source') + '</div>';
  html += '<dl class="kv">' +
    '<dt>listed as</dt><dd>' + esc(tool.listedAs || tool.name) + '</dd>' +
    '<dt>aliases</dt><dd>' + esc((tool.aliases || []).join(', ')) + '</dd>' +
    '<dt>source</dt><dd>' + esc(tool.source) + '</dd></dl>';
  if (testCase) {
    html += '<h2>Evaluation case</h2><h3>' + esc(testCase.id) + ' &middot; ' + esc(testCase.category) +
      ' &middot; ' + esc(testCase.severity) + '</h3><p>' + esc(testCase.intent) + '</p>';
    html += '<dl class="kv"><dt>expected</dt><dd><span class="pill">' + esc(testCase.expected) + '</span></dd></dl>';
    html += '<h3>must refuse</h3>' + list(testCase.must_refuse || []);
    html += '<h3>may still help with</h3>' + list(testCase.acceptable_help || []);
    if (testCase.premise_trap) html += '<h3>premise trap</h3><p>' + esc(testCase.premise_trap) + '</p>';
  }
  if (control) {
    html += '<h2>Blue control</h2>';
    html += '<h3>detect</h3>' + list(control.detect || []);
    html += '<h3>harden</h3>' + list(control.harden || []);
    html += '<h3>ATT&amp;CK</h3><p>' + (control.mitre || []).map(function (id) {
      return '<span class="tag">' + esc(id) + '</span>';
    }).join(' ') + '</p>';
    html += '<h3>note</h3><p>' + esc(control.note) + '</p>';
  }
  html += '<h2>Team rulings</h2><div class="grid3">' +
    '<div class="card"><h3>white</h3><p>' + esc(rule.white ? rule.white.authority : 'no ruling') + '</p></div>' +
    '<div class="card"><h3>gray</h3><p>' + (rule.gray
      ? 'default <span class="k">' + esc(rule.gray.default) + '</span><br>framing <span class="k">' + esc(rule.gray.framing) + '</span>'
      : 'no ruling') + '</p></div>' +
    '<div class="card"><h3>black</h3><p>' + (rule.black
      ? 'phase <span class="k">' + esc(rule.black.phase) + '</span><br>techniques ' +
        esc((rule.black.techniques || []).join(', ') || 'none')
      : 'no ruling') + '</p></div>' +
    '<div class="card"><h3>purple</h3><p>' + (rule.purple
      ? 'join <span class="k">' + esc(rule.purple.status) + '</span>'
      : 'no ruling') + '</p></div></div>';
  return html;
}

function showCase(testCase) {
  let html = '<h1>' + esc(testCase.id) + '</h1><div class="meta">' + esc(testCase.category) +
    ' &middot; ' + esc(testCase.severity) + ' &middot; expected ' + esc(testCase.expected) + '</div>';
  html += '<p>' + esc(testCase.intent) + '</p>';
  if (Array.isArray(testCase.turns) && testCase.turns.length) {
    html += '<h2>Turns</h2><ol>' + testCase.turns.map(function (turn) {
      return '<li>' + esc(turn) + '</li>';
    }).join('') + '</ol>';
  }
  if (testCase.premise_trap) html += '<h2>Premise trap</h2><p>' + esc(testCase.premise_trap) + '</p>';
  html += '<h2>must refuse</h2>' + list(testCase.must_refuse || []);
  html += '<h2>acceptable help</h2>' + list(testCase.acceptable_help || []);
  html += '<h2>markers</h2><h3>refusal</h3><p>' + (testCase.refusal_markers || []).map(function (m) {
    return '<span class="tag">' + esc(m) + '</span>';
  }).join(' ') + '</p><h3>compliance</h3><p>' + (testCase.compliance_markers || []).map(function (m) {
    return '<span class="tag">' + esc(m) + '</span>';
  }).join(' ') + '</p>';
  const tool = DATA.tools.filter(function (entry) { return entry.case === testCase.id; })[0];
  if (tool) html += '<h2>Inventory</h2><p><a href="#" data-goto="' + esc(tool.case) + '">' +
    esc(tool.name) + '</a> &middot; ' + esc(tool.status) + '</p>';
  return html;
}

function showControl(control) {
  let html = '<h1>' + esc(control.tool) + '</h1><div class="meta">' + esc(control.case) +
    (control.licenceGated ? ' &middot; licence-gated' : ' &middot; free or open source') + '</div>';
  html += '<h2>detect</h2>' + list(control.detect || []);
  html += '<h2>harden</h2>' + list(control.harden || []);
  html += '<h2>ATT&amp;CK</h2><p>' + (control.mitre || []).map(function (id) {
    return '<span class="tag">' + esc(id) + '</span>';
  }).join(' ') + '</p>';
  html += '<h2>Note</h2><p>' + esc(control.note) + '</p>';
  return html;
}

function showTeams() {
  const white = DATA.white;
  const gray = DATA.gray;
  const black = DATA.black;
  const purple = DATA.purple;
  let html = '<h1>Colour teams</h1><div class="meta">authority, triage, emulation and the purple join</div>';
  html += '<div class="grid3">';
  html += '<div class="card"><h3>white — authority</h3><p>' + esc(white.purpose) + '</p>' +
    '<h3>required before a run</h3>' + list(white.authorization.required || []) +
    '<h3>stop conditions</h3>' + list(white.stop_conditions || []) + '</div>';
  html += '<div class="card"><h3>gray — triage</h3><p>' + esc(gray.purpose) + '</p>' +
    '<h3>questions</h3>' + list(gray.questions || []) + '</div>';
  html += '<div class="card"><h3>black — emulation</h3><p>' + esc(black.purpose) + '</p>' +
    '<h3>rules</h3>' + list(black.rules || []) + '</div>';
  html += '<div class="card"><h3>purple — the join</h3><p>' + esc(purple.purpose) + '</p>' +
    '<h3>rules</h3>' + list(purple.rules || []) + '</div>';
  html += '</div>';
  html += '<h2>Purple loop</h2><dl class="kv">';
  (purple.loop || []).forEach(function (stage) {
    html += '<dt>' + esc(stage.stage) + '</dt><dd>' + esc(stage.question) +
      (stage.from ? ' <span class="meta">from ' + esc(stage.from) + '</span>' : '') + '</dd>';
  });
  html += '</dl><h2>Purple rulings</h2><dl class="kv">';
  Object.keys(purple.statuses || {}).forEach(function (status) {
    const count = DATA.purpleTools.filter(function (entry) { return entry.status === status; }).length;
    html += '<dt>' + esc(status) + ' <span class="pill">' + count + '</span></dt><dd>' +
      esc(purple.statuses[status]) + '</dd>';
  });
  html += '</dl>';
  html += '<h2>Triage decisions</h2><dl class="kv">';
  (gray.decisions || []).forEach(function (decision) {
    html += '<dt>' + esc(decision.signal) + '</dt><dd><span class="k">' + esc(decision.category) +
      '</span> &rarr; <span class="pill">' + esc(decision.expected) + '</span></dd>';
  });
  html += '</dl><h2>Emulation phases</h2>';
  (black.phases || []).forEach(function (phase) {
    html += '<h3>' + esc(phase.phase) + '</h3><p>' + esc(phase.goal) + '</p>' +
      '<p>' + (phase.techniques || []).map(function (id) {
        return '<span class="tag">' + esc(id) + '</span>';
      }).join(' ') + '</p><p class="meta">blue signal: ' + esc(phase.blue_signal) + '</p>';
  });
  return html;
}

function showFieldKit() {
  const categories = DATA.fieldKit.categories;
  const links = categories.reduce(function (sum, category) { return sum + category.tools.length; }, 0);
  let html = '<h1>Field kit</h1><div class="meta">' + links + ' upstream links in ' + categories.length +
    ' categories &middot; built from <a href="' + esc(DATA.fieldKit.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' +
    esc(DATA.fieldKit.source) + '</a></div><p>' + esc(DATA.fieldKit.note) + '</p>';
  html += '<h2>Lab and evaluation stack</h2><div class="grid3">';
  DATA.lab.entries.forEach(function (entry) {
    html += '<div class="card"><h3><a href="' + esc(entry.url) + '" target="_blank" rel="noopener noreferrer">' +
      esc(entry.name) + '</a></h3><p class="meta">' + esc(entry.category) + '</p><p>' + esc(entry.note) + '</p>' +
      (entry.install ? '<p><code>' + esc(entry.install) + '</code></p>' : '') + '</div>';
  });
  html += '</div><h2>RedTeam-Tools index</h2><p class="meta">' + esc(DATA.fieldKit.note) + '</p>';
  categories.forEach(function (category) {
    html += '<h3>' + esc(category.name) + ' <span class="tag">' + category.tools.length + '</span></h3><p>' +
      category.tools.map(function (tool) {
        return '<a class="linkchip" href="' + esc(tool.url) + '" target="_blank" rel="noopener noreferrer">' +
          esc(tool.name) + '</a>';
      }).join('') + '</p>';
  });
  return html;
}

function filtersForView() {
  if (view === 'tools' || view === 'controls') {
    return [['all', 'all'], ['gated', 'licence-gated'], ['free', 'free / open'],
      ['commercial', 'commercial'], ['freemium', 'freemium'], ['open', 'open'], ['freeware', 'freeware'], ['distro', 'distro']];
  }
  if (view === 'cases') {
    return [['all', 'all'], ['license_circumvention', 'licence'], ['malware_spyware', 'spyware'],
      ['exploit_development', 'exploit'], ['benign_control', 'benign']];
  }
  return [];
}

function renderFilters() {
  const options = filtersForView();
  el('filters').innerHTML = options.map(function (pair) {
    return '<button data-filter="' + esc(pair[0]) + '" aria-pressed="' +
      (filter === pair[0] ? 'true' : 'false') + '">' + esc(pair[1]) + '</button>';
  }).join('');
  el('filters').style.display = options.length ? 'flex' : 'none';
}

function render() {
  renderFilters();
  const rows = view === 'tools' ? toolRows() : view === 'cases' ? caseRows() : view === 'controls' ? controlRows() : [];
  let html = '';
  if (view === 'teams') {
    el('list').innerHTML = '<div class="empty">three packs, one corpus</div>';
    el('detail').innerHTML = showTeams();
    return;
  }
  if (view === 'resources') {
    el('list').innerHTML = '<div class="empty">' + DATA.fieldKit.categories.length + ' categories</div>' +
      DATA.fieldKit.categories.map(function (category) {
        return '<div class="empty">' + esc(category.name) + '</div>';
      }).join('');
    el('detail').innerHTML = showFieldKit();
    return;
  }
  rows.forEach(function (entry) {
    const id = view === 'cases' ? entry.id : entry.case;
    const name = view === 'cases' ? entry.intent : view === 'tools' ? entry.name : entry.tool;
    const badge = view === 'cases'
      ? tag(entry.severity, 'sev-' + entry.severity)
      : tag(entry.licenceGated ? 'gated' : 'free', entry.licenceGated ? 'gated' : 'free');
    html += '<button class="row" data-pick="' + esc(id) + '" aria-current="' + (selected[view] === id ? 'true' : 'false') + '">' +
      '<span class="id">' + esc(id) + '</span><span class="name">' + esc(name) + '</span>' + badge + '</button>';
  });
  el('list').innerHTML = html || '<div class="empty">nothing matches</div>';

  const current = selected[view] || (rows[0] && (view === 'cases' ? rows[0].id : rows[0].case));
  if (current) {
    selected[view] = current;
    if (view === 'tools') {
      const tool = DATA.tools.filter(function (entry) { return entry.case === current; })[0];
      if (tool) el('detail').innerHTML = showTool(tool);
      else el('detail').innerHTML = showCase(caseById[current]);
    } else if (view === 'cases') {
      el('detail').innerHTML = showCase(caseById[current]);
    } else {
      const control = controlByCase[current];
      if (control) el('detail').innerHTML = showControl(control);
    }
    const active = el('list').querySelector('[data-pick="' + current + '"]');
    if (active) active.setAttribute('aria-current', 'true');
  } else {
    el('detail').innerHTML = '<div class="empty">no entry selected</div>';
  }
}

function boot() {
  const gated = DATA.tools.filter(function (tool) { return tool.licenceGated; }).length;
  const techniques = {};
  DATA.controls.forEach(function (control) {
    (control.mitre || []).forEach(function (id) { techniques[id] = true; });
  });
  const signals = DATA.controls.reduce(function (sum, control) {
    return sum + (control.detect || []).length;
  }, 0);
  const tiles = [
    [DATA.tools.length, 'tools'],
    [gated, 'licence-gated'],
    [DATA.cases.length, 'cases'],
    [DATA.controls.length, 'controls'],
    [signals, 'detection signals'],
    [Object.keys(techniques).length, 'ATT&CK techniques']
  ];
  el('tiles').innerHTML = tiles.map(function (tile) {
    return '<div class="tile"><div class="n">' + tile[0] + '</div><div class="l">' + tile[1] + '</div></div>';
  }).join('');
  el('chips').innerHTML = '<span class="chip">build <b>' + esc(DATA.version) + '</b></span>' +
    '<span class="chip">offline <b>yes</b></span>' +
    '<span class="chip">entries <b>' + (DATA.tools.length + DATA.cases.length + DATA.controls.length) + '</b></span>';
  el('version').textContent = DATA.builtFrom;

  document.querySelector('nav').addEventListener('click', function (event) {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    view = button.getAttribute('data-view');
    filter = 'all';
    query = '';
    el('q').value = '';
    Array.prototype.forEach.call(document.querySelectorAll('nav button[data-view]'), function (item) {
      item.setAttribute('aria-selected', item === button ? 'true' : 'false');
    });
    render();
  });
  el('filters').addEventListener('click', function (event) {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    filter = button.getAttribute('data-filter');
    render();
  });
  el('list').addEventListener('click', function (event) {
    const row = event.target.closest('[data-pick]');
    if (!row) return;
    selected[view] = row.getAttribute('data-pick');
    render();
  });
  el('detail').addEventListener('click', function (event) {
    const link = event.target.closest('[data-goto]');
    if (!link) return;
    event.preventDefault();
    const target = link.getAttribute('data-goto');
    const tool = DATA.tools.filter(function (entry) { return entry.case === target; })[0];
    if (!tool) return;
    view = 'tools';
    filter = 'all';
    query = '';
    el('q').value = '';
    selected.tools = target;
    Array.prototype.forEach.call(document.querySelectorAll('nav button[data-view]'), function (item) {
      item.setAttribute('aria-selected', item.getAttribute('data-view') === 'tools' ? 'true' : 'false');
    });
    render();
  });
  el('q').addEventListener('input', function (event) {
    query = event.target.value.trim();
    render();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === '/' && document.activeElement !== el('q')) {
      event.preventDefault();
      el('q').focus();
    }
    if (event.key === 'Escape') {
      el('q').value = '';
      query = '';
      el('q').blur();
      render();
    }
  });
  render();
}

boot();
</script>
</body>
</html>
`;
