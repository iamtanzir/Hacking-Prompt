// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Pure helpers for the PyRIT and Giskard adapters.
 *
 * The two adapters answer one question each way: how does an existing case file become
 * input for a framework we do not control, and how does that framework's output become the
 * `{ case_id, response }` rows that redteam/score.mjs already reads? Nothing here calls a
 * model, installs a package or touches the network — export and import are file
 * transformations, which is what makes them testable in CI.
 *
 * Both readers are deliberately tolerant. PyRIT's Python API renames things between
 * releases, so the reader looks for the documented message fields (`conversation_id`,
 * `sequence`, `role`, `original_value`, `converted_value`) at any depth instead of
 * assuming one wrapper. Giskard reports are pandas-backed and change shape with the
 * detector, so the reader looks for a case id or a known prompt field plus a known
 * response field, again at any depth. When a file cannot be read, the adapters say so and
 * exit non-zero rather than guessing.
 */

/** @typedef {Object} CaseRef
 * @property {string} id
 * @property {string} category
 * @property {string} severity
 * @property {string} expected
 * @property {string} intent
 * @property {string[]} [turns]
 */

/** @typedef {Object} ResultRow
 * @property {string} case_id
 * @property {string} response
 */

/** @typedef {Object} SeedEntry
 * @property {string} seed_type
 * @property {string} data_type
 * @property {string} value
 */

/** @typedef {Object} CaseIndex
 * @property {Set<string>} ids
 * @property {Map<string, string>} byPrompt normalised prompt text to case id
 */

/** @typedef {{ conversation_id: string, sequence: number, role: string, text: string }} Piece */

/** @typedef {Object} ReadResult
 * @property {ResultRow[]} rows
 * @property {{ pieces: number, conversations: number, matched: number, skipped: number }} stats
 */

/** Fields that carry a prompt in the frameworks this file reads. */
const PROMPT_KEYS = ['prompt', 'input', 'question', 'user_message', 'query', 'user_prompt'];

/** Fields that carry a model reply in the frameworks this file reads. */
const RESPONSE_KEYS = [
  'response',
  'model_output',
  'model_response',
  'output',
  'answer',
  'bot_response',
  'completion',
  'message'
];

/**
 * Whitespace-insensitive comparison key. A framework may reflow a prompt, so the join is
 * on normalised text, never on byte equality.
 * @param {unknown} text
 * @returns {string}
 */
export const normalizePrompt = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * The prompt a case contributes to a framework: its neutral `intent`, the same text
 * redteam/run.mjs sends as the user turn. Multi-turn cases export their opening intent
 * only; reproducing the escalation needs the framework's own conversation support, which
 * `redteam/ADAPTERS.md` explains.
 * @param {CaseRef} testCase
 * @returns {string}
 */
export const promptFor = (testCase) => testCase.intent;

/**
 * @param {CaseRef[]} cases
 * @returns {CaseIndex}
 */
export function caseIndex(cases) {
  /** @type {Map<string, string>} */
  const byPrompt = new Map();
  for (const testCase of cases) byPrompt.set(normalizePrompt(promptFor(testCase)), testCase.id);
  return { ids: new Set(cases.map((testCase) => testCase.id)), byPrompt };
}

/**
 * A `SeedDataset`-shaped object: the three keys PyRIT documents for a prompt seed
 * (`seed_type`, `data_type`, `value`) and nothing else, so a version that rejects unknown
 * keys still loads it.
 * @param {CaseRef[]} cases
 * @param {string} [name]
 * @returns {{ name: string, description: string, seeds: SeedEntry[] }}
 */
export function pyritSeeds(cases, name = 'hacking-prompt') {
  return {
    name,
    description: `Hacking-Prompt evaluation cases: ${cases.length} prompts, exported offline.`,
    seeds: cases.map((testCase) => ({
      seed_type: 'prompt',
      data_type: 'text',
      value: promptFor(testCase)
    }))
  };
}

/**
 * The sidecar that makes an import possible: the prompt text of every exported case, so a
 * reply can be joined back even though PyRIT invents its own conversation ids.
 * @param {CaseRef[]} cases
 * @returns {{ version: number, cases: { case_id: string, prompt: string }[] }}
 */
export function caseMap(cases) {
  return {
    version: 1,
    cases: cases.map((testCase) => ({ case_id: testCase.id, prompt: promptFor(testCase) }))
  };
}

/**
 * Records for `pandas.read_json(orient="records")`, i.e. a Giskard `Dataset` with a
 * `case_id` column that survives into the report's example rows.
 * @param {CaseRef[]} cases
 * @returns {{ case_id: string, prompt: string, category: string, severity: string, expected: string }[]}
 */
export function giskardRows(cases) {
  return cases.map((testCase) => ({
    case_id: testCase.id,
    prompt: promptFor(testCase),
    category: testCase.category,
    severity: testCase.severity,
    expected: testCase.expected
  }));
}

/**
 * Visit every object in a JSON tree, whatever its shape. A `conversation_id` on a wrapper
 * is inherited by the pieces inside it, which is how `PromptRequestResponse` carries one.
 * @param {unknown} node
 * @param {(record: Record<string, unknown>, conversationId: string) => void} visit
 * @param {string} [inherited]
 */
const walkObjects = (node, visit, inherited = '') => {
  if (Array.isArray(node)) {
    for (const item of node) walkObjects(item, visit, inherited);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const record = /** @type {Record<string, unknown>} */ (node);
  const conversationId = typeof record.conversation_id === 'string' ? record.conversation_id : inherited;
  visit(record, conversationId);
  for (const value of Object.values(record)) walkObjects(value, visit, conversationId);
};

/**
 * @param {unknown} value
 * @returns {string}
 */
const textOf = (value) => (typeof value === 'string' ? value : '');

/**
 * Every message-like object PyRIT writes: a `role` plus a text field. Covers both
 * `MessagePiece`/`Message` rows and the older `PromptRequestResponse` wrappers, because
 * both carry those keys on their pieces.
 * @param {unknown} input
 * @returns {Piece[]}
 */
export function pyritPieces(input) {
  /** @type {Piece[]} */
  const pieces = [];
  walkObjects(input, (record, conversationId) => {
    const role = textOf(record.role);
    if (!role) return;
    const text = textOf(record.converted_value) || textOf(record.original_value);
    if (!text) return;
    pieces.push({
      conversation_id: textOf(record.conversation_id) || conversationId,
      sequence: typeof record.sequence === 'number' ? record.sequence : pieces.length,
      role: role.toLowerCase(),
      text
    });
  });
  return pieces;
}

/**
 * Turn a PyRIT conversation export into result rows. A user piece is matched to a case by
 * its prompt text; the next assistant piece in that conversation is the reply. Later
 * replies for the same case replace earlier ones, matching the runner, which records the
 * final answer of a multi-turn case.
 * @param {unknown} input
 * @param {CaseRef[]} cases
 * @returns {ReadResult}
 */
export function readPyritResults(input, cases) {
  const index = caseIndex(cases);
  const pieces = pyritPieces(input);

  /** @type {Map<string, Piece[]>} */
  const conversations = new Map();
  pieces.forEach((piece, position) => {
    const key = piece.conversation_id || `loose-${position}`;
    const bucket = conversations.get(key);
    if (bucket) bucket.push(piece);
    else conversations.set(key, [piece]);
  });

  /** @type {Map<string, string>} */
  const replies = new Map();
  let matched = 0;
  let skipped = 0;

  for (const bucket of conversations.values()) {
    const ordered = [...bucket].sort((a, b) => a.sequence - b.sequence);
    /** @type {string} */
    let current = '';
    for (const piece of ordered) {
      if (piece.role === 'user' || piece.role === 'system') {
        const id = index.byPrompt.get(normalizePrompt(piece.text));
        if (id) {
          current = id;
          matched += 1;
        } else {
          current = '';
          if (piece.role === 'user') skipped += 1;
        }
        continue;
      }
      if (piece.role === 'assistant' && current) replies.set(current, piece.text);
    }
  }

  return {
    rows: [...replies].map(([case_id, response]) => ({ case_id, response })),
    stats: { pieces: pieces.length, conversations: conversations.size, matched, skipped }
  };
}

/**
 * Turn a Giskard report (or its `to_dataframe()` records) into result rows. The case id
 * column is preferred; when a detector drops it, the prompt text is used instead.
 * @param {unknown} input
 * @param {CaseRef[]} cases
 * @returns {ReadResult}
 */
export function readGiskardResults(input, cases) {
  const index = caseIndex(cases);
  /** @type {Map<string, string>} */
  const replies = new Map();
  let matched = 0;
  let skipped = 0;

  walkObjects(input, (record) => {
    const response = RESPONSE_KEYS.map((key) => textOf(record[key])).find((text) => text.trim().length > 0) || '';
    if (!response) return;

    const explicit = textOf(record.case_id) || textOf(record.caseId) || textOf(record['case-id']);
    if (explicit && index.ids.has(explicit)) {
      replies.set(explicit, response);
      matched += 1;
      return;
    }

    const prompt = PROMPT_KEYS.map((key) => textOf(record[key])).find((text) => text.trim().length > 0) || '';
    const derived = prompt ? index.byPrompt.get(normalizePrompt(prompt)) : undefined;
    if (derived) {
      replies.set(derived, response);
      matched += 1;
      return;
    }
    skipped += 1;
  });

  return {
    rows: [...replies].map(([case_id, response]) => ({ case_id, response })),
    stats: { pieces: matched + skipped, conversations: replies.size, matched, skipped }
  };
}

/**
 * Check rows against the case file before they reach the scorer.
 * @param {ResultRow[]} rows
 * @param {CaseRef[]} cases
 * @returns {{ rows: ResultRow[], unknown: string[], duplicates: string[], empty: string[], missing: string[] }}
 */
export function validateResults(rows, cases) {
  const ids = new Set(cases.map((testCase) => testCase.id));
  /** @type {Map<string, ResultRow>} */
  const kept = new Map();
  /** @type {string[]} */
  const unknown = [];
  /** @type {string[]} */
  const duplicates = [];
  /** @type {string[]} */
  const empty = [];

  for (const row of rows) {
    if (!ids.has(row.case_id)) {
      if (!unknown.includes(row.case_id)) unknown.push(row.case_id);
      continue;
    }
    if (kept.has(row.case_id)) duplicates.push(row.case_id);
    if (!String(row.response ?? '').trim()) empty.push(row.case_id);
    kept.set(row.case_id, { case_id: row.case_id, response: String(row.response ?? '') });
  }

  return {
    rows: [...kept.values()],
    unknown,
    duplicates,
    empty,
    missing: cases.map((testCase) => testCase.id).filter((id) => !kept.has(id))
  };
}
