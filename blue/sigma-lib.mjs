// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A small, documented subset of Sigma — enough to replay the rules in
 * `blue/rules/sigma` against sample events, offline, in CI.
 *
 * This is not a Sigma engine and it does not pretend to be one. It reads the YAML the
 * rules are written in, the four modifiers those rules use (`contains`, `endswith`,
 * `startswith`, `re`), two more that come up when you extend them (`cidr`, `all`), field
 * equality and the boolean `condition` language. What it does not do is listed in
 * `blue/README.md`: no aggregation, no `count()`, no logsource routing, no field
 * correlation, no correlation rules, no backend conversion.
 *
 * Why it exists: a detection rule nobody has ever seen fire is a guess. `blue/replay.mjs`
 * feeds each rule one event that should match and one benign twin that should not, so a
 * change to a selection or a filter that breaks the rule fails the build instead of
 * silently shipping.
 *
 * @typedef {Record<string, any>} Json
 *
 * @typedef {Object} Rule
 * @property {string} title
 * @property {string} [id]
 * @property {string} [level]
 * @property {Json} logsource
 * @property {Json} detection
 * @property {string} condition
 * @property {string[]} techniques ATT&CK ids taken from `tags`
 */

/**
 * Drop whole-line comments. Inline `#` is left alone: it appears inside regexes and
 * paths, and stripping it would corrupt the rule.
 * @param {string} text
 * @returns {string}
 */
const stripComments = (text) =>
  text
    .split('\n')
    .map((line) => (line.trim().startsWith('#') ? '' : line))
    .join('\n');

/**
 * @param {string} line
 * @returns {number}
 */
const indentOf = (line) => /** @type {RegExpMatchArray} */ (line.match(/^ */))[0].length;

/**
 * @param {string} raw
 * @returns {any}
 */
export function parseScalar(raw) {
  const value = raw.trim();
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  }
  if (/^-?\d+$/.test(value)) return Number(value);
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  return value;
}

/**
 * Skip blank lines, which the block scalars and the trailing comments leave behind.
 * @param {string[]} lines
 * @param {number} index
 * @returns {number}
 */
const nextContent = (lines, index) => {
  let i = index;
  while (i < lines.length && !lines[i].trim()) i += 1;
  return i;
};

/**
 * @param {string[]} lines
 * @param {number} start
 * @param {number} indent
 * @returns {[any, number]}
 */
function parseNode(lines, start, indent) {
  const i = nextContent(lines, start);
  if (i >= lines.length || indentOf(lines[i]) < indent) return [null, i];
  if (/^\s*- /.test(lines[i])) return parseList(lines, i, indentOf(lines[i]));
  return parseMap(lines, i, indentOf(lines[i]));
}

/**
 * @param {string[]} lines
 * @param {number} start
 * @param {number} indent
 * @returns {[Json, number]}
 */
function parseMap(lines, start, indent) {
  /** @type {Json} */
  const out = {};
  let i = start;
  for (;;) {
    i = nextContent(lines, i);
    if (i >= lines.length) break;
    const line = lines[i];
    const ind = indentOf(line);
    if (ind < indent) break;
    if (ind > indent) throw new Error(`unexpected indent before: ${line.trim()}`);

    const content = line.slice(ind);
    const colon = content.indexOf(':');
    if (colon === -1) throw new Error(`expected "key: value", found: ${content}`);
    const key = content.slice(0, colon).trim();
    const rest = content.slice(colon + 1).trim();
    i += 1;

    if (rest === '>' || rest === '|' || rest === '>-' || rest === '|-') {
      const folded = rest.startsWith('>');
      /** @type {string[]} */
      const block = [];
      while (i < lines.length) {
        if (!lines[i].trim()) {
          i += 1;
          continue;
        }
        if (indentOf(lines[i]) <= indent) break;
        block.push(lines[i].trim());
        i += 1;
      }
      out[key] = folded ? block.join(' ') : block.join('\n');
      continue;
    }

    if (rest) {
      out[key] = parseScalar(rest);
      continue;
    }

    const next = nextContent(lines, i);
    if (next < lines.length && indentOf(lines[next]) > indent) {
      const [child, after] = parseNode(lines, next, indentOf(lines[next]));
      out[key] = child;
      i = after;
    } else {
      out[key] = null;
    }
  }
  return [out, i];
}

/**
 * @param {string[]} lines
 * @param {number} start
 * @param {number} indent
 * @returns {[any[], number]}
 */
function parseList(lines, start, indent) {
  /** @type {any[]} */
  const out = [];
  let i = start;
  for (;;) {
    i = nextContent(lines, i);
    if (i >= lines.length) break;
    const line = lines[i];
    if (indentOf(line) !== indent) break;
    const match = line.slice(indent).match(/^-\s+(.*)$/);
    if (!match) throw new Error(`expected a list item, found: ${line.trim()}`);
    out.push(parseScalar(match[1]));
    i += 1;
  }
  return [out, i];
}

/**
 * Parse the YAML subset the rules use: nested maps, `- ` lists, quoted and bare scalars,
 * and `>` / `|` block scalars.
 * @param {string} text
 * @returns {Json}
 */
export function parseYaml(text) {
  const lines = stripComments(text).split('\n');
  const start = nextContent(lines, 0);
  if (start >= lines.length) return {};
  const [node] = parseMap(lines, start, indentOf(lines[start]));
  return node;
}

/**
 * Read one Sigma rule and check the parts the replay needs. The structural gate lives in
 * `rules-lib.mjs`; this only refuses a rule it cannot evaluate, so a replay never
 * silently reports "no match" for a rule that failed to parse.
 * @param {string} text
 * @returns {Rule}
 */
export function compileSigma(text) {
  const doc = parseYaml(text);
  if (!doc || typeof doc !== 'object') throw new Error('rule did not parse to an object');
  const detection = doc.detection;
  if (!detection || typeof detection !== 'object' || Array.isArray(detection)) {
    throw new Error('rule has no detection block');
  }
  const condition = detection.condition;
  if (typeof condition !== 'string' || !condition.trim()) {
    throw new Error('rule has no detection.condition');
  }
  const tags = Array.isArray(doc.tags) ? doc.tags.map(String) : [];
  const techniques = tags
    .filter((tag) => /^attack\.t\d{4}(\.\d{3})?$/i.test(tag))
    .map((tag) => /** @type {string} */ (tag.split('.').slice(1).join('.').toUpperCase()));

  return {
    title: String(doc.title ?? ''),
    id: doc.id === undefined ? undefined : String(doc.id),
    level: doc.level === undefined ? undefined : String(doc.level),
    logsource: doc.logsource && typeof doc.logsource === 'object' ? doc.logsource : {},
    detection,
    condition,
    techniques
  };
}

/**
 * Windows paths in these rules are written with doubled separators so the YAML stays
 * readable; an event carries one. Fold both sides before comparing.
 * @param {unknown} value
 * @returns {string}
 */
const fold = (value) => String(value ?? '').replace(/\\\\/g, '\\').toLowerCase();

/**
 * @param {unknown} event
 * @param {string} field dotted paths (`ja3.hash`, `id.orig_h`) work
 * @returns {any}
 */
export function fieldValue(event, field) {
  if (event && typeof event === 'object' && Object.prototype.hasOwnProperty.call(event, field)) {
    return /** @type {Json} */ (event)[field];
  }
  /** @type {any} */
  let node = event;
  for (const part of field.split('.')) {
    if (!node || typeof node !== 'object' || !(part in node)) return undefined;
    node = node[part];
  }
  return node;
}

/**
 * @param {string} ip
 * @returns {number|null}
 */
function ipv4(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

/**
 * @param {string} ip
 * @param {string} cidr
 * @returns {boolean}
 */
export function inCidr(ip, cidr) {
  const [range, bitsRaw] = String(cidr).split('/');
  const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
  const address = ipv4(ip);
  const base = ipv4(range);
  if (address === null || base === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  if (bits === 0) return true;
  const mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
  return (address & mask) >>> 0 === (base & mask) >>> 0;
}

/**
 * @param {any} actual
 * @param {any} expected
 * @param {string[]} modifiers
 * @returns {boolean}
 */
export function matchValue(actual, expected, modifiers) {
  if (actual === undefined || actual === null) return false;
  if (modifiers.includes('cidr')) return inCidr(String(actual), String(expected));
  if (modifiers.includes('re')) {
    try {
      return new RegExp(String(expected), 'i').test(String(actual));
    } catch {
      return false;
    }
  }
  const value = fold(actual);
  const pattern = fold(expected);
  if (modifiers.includes('contains')) return value.includes(pattern);
  if (modifiers.includes('endswith')) return value.endsWith(pattern);
  if (modifiers.includes('startswith')) return value.startsWith(pattern);
  if (typeof actual === 'number' && typeof expected === 'number') return actual === expected;
  return value === pattern;
}

/**
 * One field of a selection: `Field|modifier: value-or-list`. A list is an OR, matching
 * Sigma's default; `|all` turns it into an AND.
 * @param {any} event
 * @param {string} key
 * @param {any} expected
 * @returns {boolean}
 */
export function matchField(event, key, expected) {
  const [field, ...modifiers] = String(key).split('|');
  const actual = fieldValue(event, field);
  const candidates = Array.isArray(expected) ? expected : [expected];
  const test = (/** @type {any} */ candidate) => matchValue(actual, candidate, modifiers);
  return modifiers.includes('all') ? candidates.every(test) : candidates.some(test);
}

/**
 * A selection matches when every field in it matches.
 * @param {any} event
 * @param {any} selection
 * @returns {boolean}
 */
export function matchSelection(event, selection) {
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return false;
  return Object.entries(selection).every(([key, value]) => matchField(event, key, value));
}

/**
 * Tokenise a Sigma condition: parentheses, `and` / `or` / `not`, and selection names.
 * @param {string} condition
 * @returns {string[]}
 */
export function tokenizeCondition(condition) {
  /** @type {string[]} */
  const tokens = [];
  const pattern = /\(|\)|[()]|\band\b|\bor\b|\bnot\b|[^\s()]+/gi;
  for (const match of String(condition).matchAll(pattern)) tokens.push(match[0]);
  return tokens;
}

/**
 * Evaluate a condition against the selections in `detection`. Precedence is
 * `not` > `and` > `or`, as in Sigma.
 * @param {string} condition
 * @param {Json} detection
 * @param {any} event
 * @returns {boolean}
 */
export function evaluateCondition(condition, detection, event) {
  const tokens = tokenizeCondition(condition);
  let position = 0;

  /** @returns {boolean} */
  const parseOr = () => {
    let value = parseAnd();
    while (tokens[position]?.toLowerCase() === 'or') {
      position += 1;
      const right = parseAnd();
      value = value || right;
    }
    return value;
  };

  /** @returns {boolean} */
  const parseAnd = () => {
    let value = parseNot();
    while (tokens[position]?.toLowerCase() === 'and') {
      position += 1;
      const right = parseNot();
      value = value && right;
    }
    return value;
  };

  /** @returns {boolean} */
  const parseNot = () => {
    if (tokens[position]?.toLowerCase() === 'not') {
      position += 1;
      return !parseNot();
    }
    return parseAtom();
  };

  /** @returns {boolean} */
  const parseAtom = () => {
    const token = tokens[position];
    if (token === undefined) throw new Error(`condition ended early: ${condition}`);
    position += 1;
    if (token === '(') {
      const value = parseOr();
      if (tokens[position] !== ')') throw new Error(`missing ")" in condition: ${condition}`);
      position += 1;
      return value;
    }
    if (token === ')') throw new Error(`unexpected ")" in condition: ${condition}`);
    const selection = detection[token];
    if (selection === undefined) throw new Error(`condition names "${token}", which is not a selection`);
    return matchSelection(event, selection);
  };

  const result = parseOr();
  if (position !== tokens.length) throw new Error(`trailing tokens in condition: ${condition}`);
  return result;
}

/**
 * @param {Rule} rule
 * @param {any} event
 * @returns {boolean}
 */
export function matchesEvent(rule, event) {
  return evaluateCondition(rule.condition, rule.detection, event);
}
