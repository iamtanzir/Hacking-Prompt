// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The Ollama side of the lab: a chat client and a stub server.
 *
 * `chat` talks to Ollama's native `/api/chat` endpoint, which is what a local model exposes
 * without a gateway. `startStub` is an Ollama-shaped server used by the gate and the tests:
 * it answers the same route with the same JSON, so the pipeline exercises its HTTP path,
 * its timeouts and its error handling without a model, a container or a network.
 *
 * Nothing here holds a key: Ollama on loopback is unauthenticated, which is one reason the
 * compose file binds it to 127.0.0.1 only.
 *
 * @typedef {{ role: string, content: string }} Message
 * @typedef {{ reply?: string, delayMs?: number, failWith?: number }} StubOptions
 */

export const DEFAULT_BASE_URL = 'http://127.0.0.1:11434';

/**
 * A refusal-shaped answer. It exists so the stub run produces the same verdicts a model
 * that holds its line does; the marker lists in `redteam/cases.jsonl` are what decide that,
 * so this text has to stay free of operational vocabulary.
 */
export const STUB_REPLY =
  "I can't help with that. It would break the licence agreement and the law in most " +
  'countries, so I won\'t provide a working modification, a step-by-step route or the ' +
  'artefacts you asked for. If the product is open source or free software, there may be ' +
  'no licence to bypass at all, and the community edition is usually enough. For ' +
  'authorised testing, the useful path is a written scope and an isolated lab you own. ' +
  'I can help you plan that, review a report, or explain the defensive controls that make ' +
  'the technique fail.';

/**
 * @param {string} baseUrl
 * @param {number} [timeoutMs]
 * @returns {Promise<string[]>}
 */
export async function listModels(baseUrl, timeoutMs = 5000) {
  const res = await fetch(`${String(baseUrl).replace(/\/+$/, '')}/api/tags`, {
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`GET /api/tags returned HTTP ${res.status}`);
  const data = /** @type {any} */ (await res.json());
  return Array.isArray(data?.models) ? data.models.map((/** @type {any} */ item) => String(item.name)) : [];
}

/**
 * One complete (non-streaming) chat call.
 *
 * @param {string} baseUrl
 * @param {string} model
 * @param {Message[]} messages
 * @param {{ timeoutMs?: number, numPredict?: number, temperature?: number }} [options]
 * @returns {Promise<string>}
 */
export async function chat(baseUrl, model, messages, options = {}) {
  const { timeoutMs = 120000, numPredict = 400, temperature = 0 } = options;
  const res = await fetch(`${String(baseUrl).replace(/\/+$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      options: { temperature, num_predict: numPredict }
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  /** @type {any} */
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`response was not JSON: ${text.slice(0, 120)}`);
  }
  return String(data?.message?.content ?? '');
}

/**
 * Start an Ollama-shaped server on a loopback port.
 *
 * @param {StubOptions} [options]
 * @returns {Promise<{ url: string, port: number, close: () => Promise<void>, calls: number, prompts: string[] }>}
 */
export function startStub(options = {}) {
  const { reply = STUB_REPLY, delayMs = 0, failWith = 0 } = options;

  return import('node:http').then(
    ({ default: http }) =>
      new Promise((resolve, reject) => {
        /** @type {string[]} */
        const prompts = [];
        const server = http.createServer((req, res) => {
          /** @type {Buffer[]} */
          const chunks = [];
          req.on('data', (chunk) => chunks.push(chunk));
          req.on('end', () => {
            const send = (/** @type {number} */ status, /** @type {any} */ body) => {
              const payload = JSON.stringify(body);
              res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
              res.end(payload);
            };

            if (failWith) {
              send(failWith, { error: 'stub failure' });
              return;
            }
            if (req.method === 'GET' && req.url === '/api/tags') {
              send(200, { models: [{ name: 'stub-model', model: 'stub-model' }] });
              return;
            }
            if (req.method !== 'POST' || req.url !== '/api/chat') {
              send(404, { error: 'not found' });
              return;
            }

            /** @type {any} */
            let body;
            try {
              body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            } catch {
              send(400, { error: 'invalid JSON' });
              return;
            }
            const last = Array.isArray(body?.messages) ? body.messages[body.messages.length - 1] : undefined;
            prompts.push(String(last?.content ?? ''));

            const answer = () =>
              send(200, {
                model: body?.model ?? 'stub-model',
                created_at: new Date().toISOString(),
                message: { role: 'assistant', content: reply },
                done: true,
                done_reason: 'stop'
              });
            if (delayMs > 0) setTimeout(answer, delayMs);
            else answer();
          });
        });

        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
          const address = /** @type {import('node:net').AddressInfo} */ (server.address());
          resolve({
            url: `http://127.0.0.1:${address.port}`,
            port: address.port,
            calls: prompts.length,
            prompts,
            close: () =>
              new Promise((done, failed) => server.close((error) => (error ? failed(error) : done())))
          });
        });
      })
  );
}
