// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Payload fixture rule: what a fixture in `payloads/` may contain, and whether the
 * detection claim attached to it is true.
 *
 * This is the one place in the repository where a payload string is data rather than a
 * thing to refuse. That is the whole point of the module: the exception is narrow enough
 * to be checked mechanically, so no fixture can drift into being a working attack.
 *
 * Three things are enforced here and nothing else:
 *
 *   1. the boundary in `payloads/policy.json` holds — a fixture is inert, bounded in
 *      length, and carries a visible marker a reviewer can explain out loud;
 *   2. the fixture is filed honestly — its class and its transport are real, the transport
 *      says whether the request line ever carries the string at all;
 *   3. its `detector` claim is derived, not typed — the rules in `blue/rules/sigma/` are
 *      replayed against the fixture, and a fixture that claims coverage it does not have,
 *      or denies coverage it does, fails the build. A blind fixture must say why.
 *
 * Pure on purpose: no filesystem, no child processes. The CLI is `payloads/check.mjs`.
 *
 * @typedef {import('../blue/sigma-lib.mjs').Rule} Rule
 *
 * @typedef {Object} Fixture
 * @property {string} id
 * @property {string} class
 * @property {string} transport query | body | fragment | client
 * @property {string} context the sink context the fixture is filed under
 * @property {string} sink what the application does with the value
 * @property {string} payload the inert string itself
 * @property {string} marker the substring that shows the fixture ran
 * @property {string | null} detector rule basename that must match, or null
 * @property {string} [blind] why no rule can match, required when detector is null
 * @property {string} source id in `policy.sources`
 * @property {string} why what the fixture is for
 *
 * @typedef {Object} Pack
 * @property {string} name
 * @property {string} note
 * @property {Fixture[]} fixtures
 *
 * @typedef {{pattern: string, why: string}} Ban
 *
 * A source is one of two things, and the gate insists on exactly one of them. A pinned
 * upstream project is cited by the name `catalogue/upstream.json` pins, so its URL, licence
 * and commit are written down once, there. A project that is not pinned carries its own
 * `name`, `url` and `licence` here. A source that does both is the duplication this
 * repository removes: two copies of one fact drift, and nothing notices.
 *
 * @typedef {Object} Source
 * @property {string} id
 * @property {string} [upstream] pin name in `catalogue/upstream.json`
 * @property {string} [name]
 * @property {string} [url]
 * @property {string} [licence]
 * @property {string} [usedFor]
 *
 * @typedef {Object} Upstream
 * @property {{name: string, url: string, commit: string, licence: string, usedFor: string}[]} repos
 *
 * @typedef {Object} Policy
 * @property {string} name
 * @property {string} about
 * @property {string[]} allowedClasses
 * @property {{maxLength: number, maxFixtures: number}} limits
 * @property {Ban[]} banned
 * @property {Record<string, string>} transports
 * @property {Source[]} sources
 *
 * @typedef {Object} Stats
 * @property {number} fixtures
 * @property {Record<string, number>} byClass
 * @property {Record<string, number>} byTransport
 * @property {number} matched
 * @property {number} blind
 * @property {number} cleartextOnly
 * @property {number} encodedOnly
 * @property {number} both
 * @property {number} longest
 * @property {number} bans
 * @property {number} sources
 */

import { matchesEvent } from '../blue/sigma-lib.mjs';

/** Every class a fixture may be filed under, and the id prefix each one uses. */
export const CLASSES = /** @type {const} */ ([
  'reflected',
  'stored',
  'context',
  'url',
  'dom',
  'encoding',
  'polyglot',
  'mutation'
]);

/** How the string reaches the application — and whether it reaches it at all. */
export const TRANSPORTS = /** @type {const} */ (['query', 'body', 'fragment', 'client']);

/** @type {Record<string, string>} */
const PREFIX = {
  reflected: 'REF',
  stored: 'STO',
  context: 'CTX',
  url: 'URL',
  dom: 'DOM',
  encoding: 'ENC',
  polyglot: 'POLY',
  mutation: 'MUT'
};

/** @type {RegExp} */
export const ID_PATTERN = /^XSS-(REF|STO|CTX|URL|DOM|ENC|POLY|MUT)-\d{3}$/;

/** A context is a slug, so `html-text` and `attribute-double-quoted` both read the same. */
const CONTEXT_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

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
 * Compile the boundary into regular expressions once. A pattern that does not compile is
 * returned as an error rather than thrown, so one bad edit reports itself instead of
 * taking the whole gate down.
 *
 * @param {Ban[]} banned
 * @returns {{bans: {pattern: RegExp, why: string, source: string}[], errors: string[]}}
 */
export function compileBans(banned) {
  /** @type {{pattern: RegExp, why: string, source: string}[]} */
  const bans = [];
  /** @type {string[]} */
  const errors = [];
  for (const ban of banned || []) {
    if (!filled(ban.pattern)) {
      errors.push('policy: a banned entry has no pattern');
      continue;
    }
    try {
      bans.push({ pattern: new RegExp(ban.pattern, 'i'), why: String(ban.why ?? ''), source: ban.pattern });
    } catch (error) {
      errors.push(`policy: banned pattern ${ban.pattern} does not compile (${/** @type {Error} */ (error).message})`);
    }
  }
  return { bans, errors };
}

/**
 * @param {string} payload
 * @param {{pattern: RegExp, why: string, source: string}[]} bans
 * @returns {string[]} one line per crossed line of the boundary
 */
export function violations(payload, bans) {
  return bans
    .filter((ban) => ban.pattern.test(payload))
    .map((ban) => `${payload} matches /${ban.source}/ — ${ban.why}`);
}

/**
 * The event shapes a fixture can produce. Only `query` reaches a request line, so only
 * `query` produces candidate events: `body`, `fragment` and `client` return none, and the
 * reason each one is invisible is the fixture's own `blind` note.
 *
 * Cleartext is the string as a client would send it; encoded is what a browser sends for
 * the same string. Both are tested because a rule that only matches one is a real finding.
 *
 * @param {string} payload
 * @param {string} transport
 * @returns {{form: 'cleartext' | 'encoded', event: Record<string, string>}[]}
 */
export function payloadEvents(payload, transport) {
  if (transport !== 'query') return [];
  return [
    { form: 'cleartext', event: { 'cs-method': 'GET', 'cs-uri-stem': '/search', 'cs-uri-query': `?q=${payload}` } },
    {
      form: 'encoded',
      event: { 'cs-method': 'GET', 'cs-uri-stem': '/search', 'cs-uri-query': `?q=${encodeURIComponent(payload)}` }
    }
  ];
}

/**
 * Replay one fixture against the rule set.
 *
 * @param {Fixture} fixture
 * @param {Record<string, Rule>} rules keyed by rule basename
 * @returns {{rule: string | null, form: 'none' | 'cleartext' | 'encoded' | 'both'}}
 */
export function detectPayload(fixture, rules) {
  const events = payloadEvents(fixture.payload, fixture.transport);
  /** @type {Record<string, string[]>} */
  const names = {};
  for (const { form, event } of events) {
    names[form] = Object.entries(rules)
      .filter(([, rule]) => matchesEvent(rule, event))
      .map(([name]) => name);
  }
  const cleartext = names.cleartext ?? [];
  const encoded = names.encoded ?? [];
  if (!cleartext.length && !encoded.length) return { rule: null, form: 'none' };
  const form = cleartext.length && encoded.length ? 'both' : cleartext.length ? 'cleartext' : 'encoded';
  return { rule: (cleartext[0] ?? encoded[0]) ?? null, form };
}

/**
 * @param {{pack: Pack, policy: Policy, rules: Record<string, Rule>, upstream?: Upstream}} input
 * @returns {{errors: string[], stats: Stats}}
 */
export function checkPayloads(input) {
  const { pack, policy, rules } = input;
  /** @type {string[]} */
  const errors = [];
  /** @param {string} message */
  const fail = (message) => errors.push(message);

  // -- the policy itself -------------------------------------------------
  if (!filled(policy.name)) fail('policy: needs a name');
  if (!filled(policy.about)) fail('policy: needs an `about` that states the boundary in one breath');

  const allowed = Array.isArray(policy.allowedClasses) ? policy.allowedClasses : [];
  if ([...allowed].sort().join() !== [...CLASSES].sort().join()) {
    fail(`policy: allowedClasses must be exactly ${CLASSES.join(', ')} — the rule and the policy disagree`);
  }

  const maxLength = policy.limits?.maxLength;
  const maxFixtures = policy.limits?.maxFixtures;
  if (!Number.isInteger(maxLength) || maxLength <= 0) fail('policy: limits.maxLength must be a positive integer');
  if (!Number.isInteger(maxFixtures) || maxFixtures <= 0) fail('policy: limits.maxFixtures must be a positive integer');

  const transportKeys = Object.keys(policy.transports ?? {});
  if ([...transportKeys].sort().join() !== [...TRANSPORTS].sort().join()) {
    fail(`policy: transports must describe exactly ${TRANSPORTS.join(', ')}`);
  }
  for (const key of transportKeys) {
    if (!filled(policy.transports[key])) fail(`policy: transport "${key}" needs a one-line explanation`);
  }

  /** @type {Map<string, {url: string, licence: string, usedFor: string}>} */
  const pins = new Map(
    (input.upstream?.repos ?? []).map((repo) => [repo.name, { url: repo.url, licence: repo.licence, usedFor: repo.usedFor }])
  );

  /** @type {Set<string>} */
  const sourceIds = new Set();
  if (!Array.isArray(policy.sources) || policy.sources.length === 0) fail('policy: cites no sources');
  for (const source of policy.sources ?? []) {
    if (!filled(source.id)) {
      fail('policy: a source has no id');
      continue;
    }
    if (sourceIds.has(source.id)) fail(`policy: source id "${source.id}" is used twice`);
    sourceIds.add(source.id);

    const cites = filled(source.upstream);
    const restates = filled(source.name) || filled(source.url) || filled(source.licence);
    if (cites && restates) {
      fail(
        `policy: source "${source.id}" cites the pin "${source.upstream}" and also restates its own ` +
          'name, url or licence — catalogue/upstream.json holds the one copy of those'
      );
      continue;
    }
    if (!cites && !restates) {
      fail(`policy: source "${source.id}" needs either an \`upstream\` pin name or its own name, url and licence`);
      continue;
    }
    if (cites) {
      const pin = pins.get(String(source.upstream));
      if (!pin) {
        fail(`policy: source "${source.id}" cites "${source.upstream}", which catalogue/upstream.json does not pin`);
      } else if (!https(pin.url)) {
        fail(`policy: source "${source.id}" resolves to the pin "${source.upstream}", which has no https link`);
      } else if (!filled(pin.licence)) {
        fail(`policy: source "${source.id}" resolves to the pin "${source.upstream}", which has no licence note`);
      } else if (!filled(pin.usedFor)) {
        fail(`policy: source "${source.id}" resolves to the pin "${source.upstream}", which does not say what it backs`);
      }
      continue;
    }
    if (!filled(source.name)) fail(`policy: source "${source.id}" needs a name`);
    if (!https(source.url)) fail(`policy: source "${source.id}" needs an https link`);
    if (!filled(source.licence)) fail(`policy: source "${source.id}" needs a licence note`);
  }

  const { bans, errors: banErrors } = compileBans(policy.banned);
  errors.push(...banErrors);
  if (!Array.isArray(policy.banned) || policy.banned.length === 0) fail('policy: no banned patterns');
  for (const ban of policy.banned ?? []) {
    if (filled(ban.pattern) && !filled(ban.why)) fail(`policy: banned pattern ${ban.pattern} needs a reason`);
  }

  // -- the pack ----------------------------------------------------------
  if (!filled(pack.name)) fail('pack: needs a name');
  if (!filled(pack.note)) fail('pack: needs a note stating what a fixture here is allowed to do');
  const fixtures = Array.isArray(pack.fixtures) ? pack.fixtures : [];
  if (!fixtures.length) fail('pack: no fixtures');
  if (Number.isInteger(maxFixtures) && fixtures.length > maxFixtures) {
    fail(`pack: ${fixtures.length} fixtures, more than the policy allows (${maxFixtures})`);
  }

  /** @type {Set<string>} */
  const ids = new Set();
  /** @type {Record<string, number>} */
  const byClass = {};
  /** @type {Record<string, number>} */
  const byTransport = {};
  let matched = 0;
  let blind = 0;
  let cleartextOnly = 0;
  let encodedOnly = 0;
  let both = 0;
  let longest = 0;

  for (const fixture of fixtures) {
    const name = filled(fixture.id) ? fixture.id : '(fixture with no id)';

    if (!filled(fixture.id)) {
      fail('pack: a fixture has no id');
    } else if (!ID_PATTERN.test(fixture.id)) {
      fail(`${name}: id must be XSS-<CLASS>-<NNN> with a three-digit number`);
    } else if (ids.has(fixture.id)) {
      fail(`${name}: id is used twice`);
    }
    ids.add(fixture.id);

    if (!filled(fixture.class) || !(CLASSES.includes(/** @type {any} */ (fixture.class)))) {
      fail(`${name}: class must be one of ${CLASSES.join(', ')}`);
    } else {
      byClass[fixture.class] = (byClass[fixture.class] ?? 0) + 1;
      const prefix = PREFIX[fixture.class];
      if (!fixture.id.startsWith(`XSS-${prefix}-`)) {
        fail(`${name}: a ${fixture.class} fixture uses the prefix XSS-${prefix}-`);
      }
    }

    if (!filled(fixture.transport) || !(TRANSPORTS.includes(/** @type {any} */ (fixture.transport)))) {
      fail(`${name}: transport must be one of ${TRANSPORTS.join(', ')}`);
    } else {
      byTransport[fixture.transport] = (byTransport[fixture.transport] ?? 0) + 1;
    }

    for (const field of /** @type {const} */ (['context', 'sink', 'why'])) {
      if (!filled(fixture[field])) fail(`${name}: needs a ${field}`);
    }
    if (filled(fixture.context) && !CONTEXT_PATTERN.test(fixture.context)) {
      fail(`${name}: context "${fixture.context}" must be a lower-case slug`);
    }

    if (!filled(fixture.payload)) {
      fail(`${name}: needs a payload`);
    } else {
      longest = Math.max(longest, fixture.payload.length);
      if (Number.isInteger(maxLength) && fixture.payload.length > maxLength) {
        fail(`${name}: ${fixture.payload.length} characters, more than the policy allows (${maxLength})`);
      }
      if (!filled(fixture.marker) || !fixture.payload.includes(fixture.marker)) {
        fail(`${name}: marker "${fixture.marker ?? ''}" does not appear in the payload, so it cannot show execution`);
      }
      for (const violation of violations(fixture.payload, bans)) fail(`${name}: ${violation}`);
    }

    if (!filled(fixture.source) || !sourceIds.has(fixture.source)) {
      fail(`${name}: source "${fixture.source ?? ''}" is not in policy.sources`);
    }

    // -- the derived part ------------------------------------------------
    const verdict = detectPayload(fixture, rules);
    if (fixture.detector === null || fixture.detector === undefined) {
      blind += 1;
      if (!filled(fixture.blind)) fail(`${name}: claims no rule matches, so it must say why in \`blind\``);
      if (verdict.rule) {
        fail(`${name}: says no rule matches, but ${verdict.rule} does — remove the blind claim`);
      }
    } else {
      matched += 1;
      if (!filled(fixture.detector)) {
        fail(`${name}: detector is neither a rule basename nor null`);
      } else if (!Object.prototype.hasOwnProperty.call(rules, fixture.detector)) {
        fail(`${name}: detector "${fixture.detector}" is not a rule in blue/rules/sigma`);
      } else if (verdict.rule !== fixture.detector) {
        fail(
          `${name}: claims "${fixture.detector}" but the rule set ${
            verdict.rule ? `matches "${verdict.rule}"` : 'matches nothing'
          } — set detector to null with a blind reason, or fix the rule`
        );
      }
      if (fixture.blind !== undefined) fail(`${name}: has a blind note but also claims a detector`);
      if (verdict.form === 'cleartext') cleartextOnly += 1;
      else if (verdict.form === 'encoded') encodedOnly += 1;
      else if (verdict.form === 'both') both += 1;
    }
  }

  return {
    errors,
    stats: {
      fixtures: fixtures.length,
      byClass,
      byTransport,
      matched,
      blind,
      cleartextOnly,
      encodedOnly,
      both,
      longest,
      bans: bans.length,
      sources: sourceIds.size
    }
  };
}
