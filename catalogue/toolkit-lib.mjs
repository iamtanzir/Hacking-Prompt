// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Menu rules for `catalogue/toolkit.mjs`: the upstream index presented the way an all-in-one
 * toolkit presents itself — a numbered category menu, then the links inside one category —
 * over names and links this repository already checks.
 *
 * It invents no fact. Every number is the length of an array `catalogue/check.mjs` has
 * already validated, so the menu cannot disagree with the gate about a count, a category
 * name or a detection mapping. Selection and rendering are pure, which is why they have a
 * unit test; the CLI is a thin reader that only parses its arguments.
 *
 * @typedef {{name: string, url: string, httpOnly?: boolean}} Link
 * @typedef {{name: string, techniques: string[], tools: Link[]}} Category
 * @typedef {{name: string, source: string, sourceUrl: string, note: string, categories: Category[]}} Guide
 * @typedef {{tool: string, case: string, mitre?: string[]}} Control
 * @typedef {{name: string, note: string, entries: {name: string, category: string, url: string, note: string, install?: string}[]}} Lab
 * @typedef {{name: string, url: string, commit: string, licence: string, archive: string, usedFor: string}} Pin
 * @typedef {{note: string, retrieved: string, repos: Pin[]}} Upstream
 *
 * @typedef {Object} MenuRow
 * @property {string} name
 * @property {number} links
 * @property {string[]} techniques
 * @property {string[]} covered
 * @property {boolean} gap a category with no ATT&CK mapping at all
 *
 * @typedef {Object} Menu
 * @property {MenuRow[]} rows
 * @property {{categories: number, links: number, techniques: number, covered: number, gaps: number, labCards: number, pins: number}} totals
 *
 * @typedef {Object} Match
 * @property {string} name
 * @property {string} url
 * @property {string} category
 * @property {string[]} techniques
 */

/**
 * @param {unknown} value
 * @returns {string[]}
 */
const strings = (value) => (Array.isArray(value) ? value.map((entry) => String(entry)) : []);

/**
 * The menu, from the four data files the catalogue gate reads.
 *
 * @param {{guide: Guide, controls: Control[], lab: Lab, upstream: Upstream}} input
 * @returns {Menu}
 */
export function buildMenu(input) {
  /** @type {Set<string>} */
  const blue = new Set(input.controls.flatMap((control) => control.mitre ?? []));

  /** @type {MenuRow[]} */
  const rows = (input.guide.categories ?? []).map((category) => {
    const techniques = strings(category.techniques);
    return {
      name: category.name,
      links: (category.tools ?? []).length,
      techniques,
      covered: techniques.filter((technique) => blue.has(technique)),
      gap: techniques.length === 0
    };
  });

  return {
    rows,
    totals: {
      categories: rows.length,
      links: rows.reduce((total, row) => total + row.links, 0),
      techniques: new Set(rows.flatMap((row) => row.techniques)).size,
      covered: new Set(rows.flatMap((row) => row.covered)).size,
      gaps: rows.filter((row) => row.gap).length,
      labCards: (input.lab.entries ?? []).length,
      pins: (input.upstream.repos ?? []).length
    }
  };
}

/**
 * One line per category, numbered from 1 so a number can be typed back in.
 *
 * A category that maps to no ATT&CK technique says so instead of showing `0/0`: those rows
 * are the finding, and printing them as covered would be the one dishonest line the menu
 * could produce.
 *
 * @param {Menu} menu
 * @returns {string}
 */
export function renderMenu(menu) {
  const width = Math.max(12, ...menu.rows.map((row) => row.name.length));
  const lines = menu.rows.map((row, index) => {
    const id = String(index + 1).padStart(2);
    const links = `${row.links} ${row.links === 1 ? 'link' : 'links'}`.padStart(11);
    const mapping = row.gap
      ? 'no detection mapping yet'
      : `${row.covered.length}/${row.techniques.length} techniques mapped`;
    return `  ${id}  ${row.name.padEnd(width)}  ${links}   ${mapping}`;
  });

  const totals = menu.totals;
  lines.push('');
  lines.push(
    `  ${totals.links} upstream links in ${totals.categories} categories, ` +
      `${totals.pins} pinned lab projects`
  );
  if (totals.gaps) {
    lines.push(
      `  ${totals.gaps} ${totals.gaps === 1 ? 'category maps' : 'categories map'} to no detection yet — a gap, not a count`
    );
  }
  return lines.join('\n');
}

/**
 * Pick a category by its number or its name (exact, then prefix, case-insensitive).
 *
 * @param {Guide} guide
 * @param {string} key
 * @returns {Category | null}
 */
export function selectCategory(guide, key) {
  const term = key.trim();
  if (!term) return null;
  const categories = guide.categories ?? [];
  if (/^\d+$/.test(term)) return categories[Number(term) - 1] ?? null;
  const lower = term.toLowerCase();
  return (
    categories.find((category) => category.name.toLowerCase() === lower) ??
    categories.find((category) => category.name.toLowerCase().startsWith(lower)) ??
    null
  );
}

/**
 * Tools whose name — or whose category's name — contains the term.
 *
 * @param {Guide} guide
 * @param {string} term
 * @returns {Match[]}
 */
export function findTools(guide, term) {
  const needle = term.trim().toLowerCase();
  if (!needle) return [];
  /** @type {Match[]} */
  const matches = [];
  for (const category of guide.categories ?? []) {
    const wholeCategory = category.name.toLowerCase().includes(needle);
    for (const tool of category.tools ?? []) {
      if (!wholeCategory && !tool.name.toLowerCase().includes(needle)) continue;
      matches.push({
        name: tool.name,
        url: tool.url,
        category: category.name,
        techniques: strings(category.techniques)
      });
    }
  }
  return matches;
}

/**
 * The links inside one category, one per line, with the link and nothing to run.
 *
 * @param {Category} category
 * @param {number} position one-based position in the menu
 * @param {Control[]} controls
 * @returns {string}
 */
export function renderCategory(category, position, controls) {
  /** @type {Set<string>} */
  const blue = new Set(controls.flatMap((control) => control.mitre ?? []));
  const techniques = strings(category.techniques);
  const covered = techniques.filter((technique) => blue.has(technique));
  const tools = category.tools ?? [];

  const lines = [
    `  ${String(position).padStart(2)}  ${category.name} — ${tools.length} ${tools.length === 1 ? 'link' : 'links'}`,
    `      ${
      techniques.length
        ? `ATT&CK: ${techniques.join(', ')} (${covered.length}/${techniques.length} mapped to a control)`
        : 'ATT&CK: none — no control in blue/controls.json covers this category, so nothing here is watched'
    }`,
    ''
  ];
  for (const tool of tools) lines.push(`   ${tool.name.padEnd(34)} ${tool.url}`);
  return lines.join('\n');
}

/**
 * The lab cards, with the licence and the pin that make each one a citation rather than a
 * copy. A pin with no card cannot happen — the gate fails first — so a card without a pin
 * simply prints `unpinned` and never a guessed commit.
 *
 * @param {Lab} lab
 * @param {Upstream} upstream
 * @returns {string}
 */
export function renderLab(lab, upstream) {
  /** @type {Map<string, Pin>} */
  const pins = new Map((upstream.repos ?? []).map((repo) => [repo.name, repo]));
  const lines = [];
  for (const entry of lab.entries ?? []) {
    const pin = pins.get(entry.name);
    lines.push(`  ${entry.name} — ${entry.category}`);
    lines.push(`     ${entry.url}`);
    lines.push(
      `     ${pin ? `${pin.licence} · ${pin.commit.slice(0, 12)}` : 'unpinned'} · ${entry.note}`
    );
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}
