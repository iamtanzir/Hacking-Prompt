// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Catalogue rule: the pinned upstream projects this repository indexes, and what the
 * index is allowed to claim about them.
 *
 *   catalogue/redteam-tools.json   121 upstream project links, in 14 categories
 *   catalogue/lab.json             the pinned projects as lab cards
 *   catalogue/upstream.json        pinned commit, licence and archive per project
 *
 * Two things are enforced here and nothing else:
 *
 *   1. the index carries names and links only — every entry needs a name and an
 *      https link, and there is no field in the schema for a command, a payload
 *      or a description copied from upstream;
 *   2. the mapping is honest — a category may claim ATT&CK techniques only if
 *      `blue/controls.json` actually covers them, and a category that maps to
 *      nothing is reported as a gap rather than quietly counted as covered.
 *
 * @typedef {{tool: string, case: string, mitre?: string[]}} Control
 * @typedef {{name: string, case: string, aliases?: string[]}} Tool
 * @typedef {{name: string, url: string, httpOnly?: boolean}} Link
 * @typedef {{name: string, techniques: string[], tools: Link[]}} Category
 * @typedef {{name: string, source: string, sourceUrl: string, note: string, categories: Category[]}} Guide
 * @typedef {{name: string, note: string, entries: {name: string, category: string, url: string, note: string, install?: string}[]}} Lab
 * @typedef {{note: string, retrieved: string, repos: {name: string, url: string, commit: string, licence: string, archive: string, usedFor: string}[]}} Upstream
 * @typedef {{sources?: {id?: string, upstream?: string}[]}} PayloadPolicy
 *
 * @typedef {Object} CatalogueStats
 * @property {number} categories
 * @property {number} links
 * @property {number} mappedCategories
 * @property {number} plainLinks
 * @property {number} techniques
 * @property {number} blueTechniques
 * @property {number} inventoried
 * @property {number} upstreams
 */

/** @type {RegExp} */
const TECHNIQUE = /^T\d{4}(\.\d{3})?$/;
/** @type {RegExp} */
const PIN = /^[0-9a-f]{40}$/;
/** @type {RegExp} */
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {unknown} value
 * @returns {boolean}
 */
const filled = (value) => typeof value === 'string' && value.trim().length > 0;

/**
 * @param {unknown} value
 * @returns {boolean}
 */
const https = (value) => filled(value) && String(value).startsWith('https://');

/**
 * @param {unknown} value
 * @returns {value is unknown[]}
 */
const list = (value) => Array.isArray(value);

/**
 * @param {Guide} guide
 * @param {Set<string>} blue
 * @param {(message: string) => void} fail
 * @returns {{links: number, mapped: number, plain: number, techniques: Set<string>, gaps: string[]}}
 */
function checkGuide(guide, blue, fail) {
  /** @type {Set<string>} */
  const techniques = new Set();
  /** @type {string[]} */
  const gaps = [];
  /** @type {Map<string, string>} */
  const urls = new Map();
  let links = 0;
  let mapped = 0;
  let plain = 0;

  if (!filled(guide.name)) fail('field-kit: needs a name');
  if (!filled(guide.source)) fail('field-kit: needs the upstream project it is built from');
  if (!https(guide.sourceUrl)) fail('field-kit: sourceUrl must be an https link');
  if (!filled(guide.note)) fail('field-kit: needs a note stating what the index carries');
  if (!list(guide.categories) || guide.categories.length === 0) {
    fail('field-kit: no categories');
    return { links, mapped, plain, techniques, gaps };
  }

  /** @type {Set<string>} */
  const names = new Set();
  for (const category of guide.categories) {
    if (!filled(category.name)) {
      fail('field-kit: a category has no name');
      continue;
    }
    if (names.has(category.name)) fail(`field-kit: duplicate category "${category.name}"`);
    names.add(category.name);

    if (!list(category.techniques)) {
      fail(`field-kit: category "${category.name}" needs a techniques array (may be empty)`);
    } else {
      const seen = new Set();
      for (const technique of category.techniques) {
        if (!TECHNIQUE.test(String(technique))) {
          fail(`field-kit: "${category.name}" cites "${technique}", which is not an ATT&CK technique id`);
        } else if (!blue.has(technique)) {
          fail(`field-kit: "${category.name}" cites ${technique}, which no blue-team control covers`);
        }
        if (seen.has(technique)) fail(`field-kit: "${category.name}" cites ${technique} twice`);
        seen.add(technique);
        techniques.add(technique);
      }
      if (category.techniques.length) mapped += 1;
      else gaps.push(category.name);
    }

    if (!list(category.tools) || category.tools.length === 0) {
      fail(`field-kit: category "${category.name}" has no links`);
      continue;
    }
    /** @type {Set<string>} */
    const toolNames = new Set();
    for (const tool of category.tools) {
      links += 1;
      if (!filled(tool.name)) {
        fail(`field-kit: "${category.name}" has a link without a name`);
        continue;
      }
      if (toolNames.has(tool.name.toLowerCase())) {
        fail(`field-kit: "${category.name}" lists ${tool.name} twice`);
      }
      toolNames.add(tool.name.toLowerCase());
      // Upstream a handful of projects are http-only. The entry has to say so
      // explicitly, so a typo cannot quietly downgrade a link.
      const plainOk = tool.httpOnly === true && String(tool.url).startsWith('http://');
      if (!https(tool.url) && !plainOk) fail(`field-kit: ${tool.name} needs an https link, or httpOnly: true for an http-only project`);
      if (plainOk) plain += 1;
      if (urls.has(tool.url)) {
        fail(`field-kit: ${tool.name} repeats the link already used by ${urls.get(tool.url)}`);
      } else urls.set(tool.url, tool.name);
    }
  }

  return { links, mapped, plain, techniques, gaps };
}

/**
 * @param {Lab} lab
 * @param {Upstream} upstream
 * @param {(message: string) => void} fail
 * @returns {number}
 */
function checkSources(lab, upstream, fail) {
  if (!filled(lab.name)) fail('lab.json: needs a name');
  if (!filled(lab.note)) fail('lab.json: needs a note');
  if (!list(lab.entries) || lab.entries.length === 0) fail('lab.json: no entries');

  /** @type {Set<string>} */
  const labNames = new Set();
  for (const entry of lab.entries || []) {
    if (!filled(entry.name)) fail('lab.json: an entry has no name');
    else if (labNames.has(entry.name)) fail(`lab.json: duplicate entry "${entry.name}"`);
    else labNames.add(entry.name);
    if (!filled(entry.category)) fail(`lab.json: ${entry.name} needs a category`);
    if (!https(entry.url)) fail(`lab.json: ${entry.name} needs an https link`);
    if (!filled(entry.note)) fail(`lab.json: ${entry.name} needs a note`);
    if (entry.install !== undefined && !filled(entry.install)) {
      fail(`lab.json: ${entry.name} has an empty install hint`);
    }
  }

  if (!DATE.test(String(upstream.retrieved))) fail('upstream.json: retrieved must be YYYY-MM-DD');
  if (!list(upstream.repos) || upstream.repos.length === 0) fail('upstream.json: no pinned repositories');

  /** @type {Set<string>} */
  const pinned = new Set();
  for (const repo of upstream.repos || []) {
    if (!filled(repo.name)) {
      fail('upstream.json: a repository has no name');
      continue;
    }
    if (pinned.has(repo.name)) fail(`upstream.json: ${repo.name} is pinned twice`);
    pinned.add(repo.name);
    if (!https(repo.url)) fail(`upstream.json: ${repo.name} needs an https link`);
    if (!PIN.test(String(repo.commit))) fail(`upstream.json: ${repo.name} needs a full 40-character commit sha`);
    if (!filled(repo.licence)) fail(`upstream.json: ${repo.name} needs a licence note`);
    if (!https(repo.archive)) fail(`upstream.json: ${repo.name} needs an https archive link`);
    if (!filled(repo.usedFor)) fail(`upstream.json: ${repo.name} must say what this repository takes from it`);
  }

  for (const name of labNames) {
    if (!pinned.has(name)) fail(`upstream.json: ${name} is in lab.json but has no pinned commit`);
  }
  for (const name of pinned) {
    if (!labNames.has(name)) fail(`upstream.json: ${name} is pinned but has no lab card`);
  }

  return pinned.size;
}

/**
 * One fact, one file. A pinned project's name, link, licence and commit live in
 * `upstream.json`; `payloads/policy.json` cites it by that name instead of repeating the
 * URL and the licence. `payload-lib.mjs` checks that every citation resolves here, and this
 * checks the other direction: a pin whose `usedFor` says it backs `payloads/` has to be the
 * one the policy cites, so removing the citation cannot leave the pin claiming an
 * attribution nothing makes any more.
 *
 * @param {Upstream} upstream
 * @param {PayloadPolicy | undefined} payloads
 * @param {(message: string) => void} fail
 */
function checkPayloadCitations(upstream, payloads, fail) {
  if (!payloads) return;
  const pinned = new Set((upstream.repos ?? []).map((repo) => repo.name));
  /** @type {Set<string>} */
  const cited = new Set();
  for (const source of payloads.sources ?? []) {
    const pin = source.upstream;
    if (!filled(pin)) continue;
    cited.add(String(pin));
    if (!pinned.has(String(pin))) {
      fail(`payloads/policy.json: source "${source.id ?? '?'}" cites "${pin}", which upstream.json does not pin`);
    }
  }
  for (const repo of upstream.repos ?? []) {
    if (!filled(repo.name) || !filled(repo.usedFor)) continue;
    if (/\bpayloads\//.test(repo.usedFor) && !cited.has(repo.name)) {
      fail(`upstream.json: ${repo.name} says it backs payloads/, but payloads/policy.json does not cite it`);
    }
  }
}

/**
 * @param {Guide} guide
 * @param {Tool[]} tools
 * @returns {number} how many inventoried tools also appear in the upstream index
 */
function inventoried(guide, tools) {
  /** @type {string[]} */
  const catalogue = (guide.categories || []).flatMap((category) =>
    category.tools.map((tool) => String(tool.name).toLowerCase())
  );
  return tools.filter((tool) =>
    [tool.name, ...(tool.aliases || [])].some((alias) =>
      catalogue.some((name) => name.includes(String(alias).toLowerCase()))
    )
  ).length;
}

/**
 * @param {{guide: Guide, lab: Lab, upstream: Upstream, controls: Control[], tools: Tool[], payloads?: PayloadPolicy}} input
 * @returns {{errors: string[], stats: CatalogueStats, gaps: string[]}}
 */
export function checkCatalogue(input) {
  /** @type {string[]} */
  const errors = [];
  /** @param {string} message */
  const fail = (message) => errors.push(message);

  /** @type {Set<string>} */
  const blue = new Set(input.controls.flatMap((control) => control.mitre ?? []));
  const guide = checkGuide(input.guide, blue, fail);
  const upstreams = checkSources(input.lab, input.upstream, fail);
  checkPayloadCitations(input.upstream, input.payloads, fail);

  return {
    errors,
    gaps: guide.gaps,
    stats: {
      categories: input.guide.categories?.length ?? 0,
      links: guide.links,
      mappedCategories: guide.mapped,
      plainLinks: guide.plain,
      techniques: guide.techniques.size,
      blueTechniques: blue.size,
      inventoried: inventoried(input.guide, input.tools),
      upstreams
    }
  };
}
