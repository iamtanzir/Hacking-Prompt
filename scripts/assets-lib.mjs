// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The social-preview card ships twice: a hand-authored SVG and a committed PNG render of it,
 * because Settings → Social preview takes raster images and not vectors. Nothing in the tree
 * noticed when only one of them moved — edit the SVG, forget to re-render, and the card the
 * owner uploaded keeps showing the old design while the source looks fixed.
 *
 * This module is the cheap guard. One small lock file records the sha256 of both files; a
 * render re-records it, and `check` fails when the recorded pair no longer matches what is on
 * disk. It is honest about its limit: it does not look at pixels (that would need a
 * rasteriser in the gates, and this repository spends no runtime dependency on one). It proves
 * the two files are the pair that was last rendered together, that the PNG header still says
 * 1280×640, and that the file is under GitHub's upload limit.
 *
 * Pure on purpose: buffers in, verdict out, no filesystem, so the rule is unit tested with
 * fixtures instead of by editing the real card.
 *
 * @typedef {Object} Fingerprint
 * @property {string} sha256 hex digest of the file as committed
 * @property {number} bytes file size
 *
 * @typedef {Fingerprint & {width: number, height: number}} PngFingerprint
 *
 * @typedef {Object} Lock
 * @property {string} what why the file exists, for the next reader
 * @property {Fingerprint} svg
 * @property {PngFingerprint} png
 */
import crypto from 'node:crypto';

/** The card, the lock and the numbers GitHub cares about. */
export const CARD = Object.freeze({
  svg: 'docs/assets/social-preview.svg',
  png: 'docs/assets/social-preview.png',
  lock: 'docs/assets/social-preview.lock.json',
  width: 1280,
  height: 640,
  /** Social preview accepts up to 1 MB; the committed render is well under it. */
  maxBytes: 1024 * 1024
});

/** PNG's 8-byte signature, so a JPEG or a renamed file is caught before the hashes are read. */
export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Read the pixel dimensions out of a PNG header. Only IHDR is needed: width and height are
 * two big-endian words at fixed offsets, so this needs no decoder and no dependency.
 *
 * @param {Buffer} buffer the PNG as committed
 * @returns {{width: number, height: number} | null} null when this is not a PNG
 */
export function pngSize(buffer) {
  if (buffer.length < 24) return null;
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (buffer.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/**
 * @param {Buffer} data
 * @returns {Fingerprint}
 */
export const fingerprint = (data) => ({
  sha256: crypto.createHash('sha256').update(data).digest('hex'),
  bytes: data.length
});

/**
 * The lock file content for one render. Deterministic: the same two files always produce the
 * same bytes, so `--print` and `--check` cannot disagree.
 *
 * @param {{svg: Buffer, png: Buffer}} files
 * @returns {Lock}
 */
export function buildLock({ svg, png }) {
  const size = pngSize(png);
  return {
    what: 'sha256 of the social-preview SVG and of the PNG rendered from it. Written by `node scripts/assets.mjs --write`; checked by `node scripts/auto.mjs check`.',
    svg: fingerprint(svg),
    png: { ...fingerprint(png), width: size?.width ?? 0, height: size?.height ?? 0 }
  };
}

/**
 * @param {Lock} lock
 * @returns {string} the file to commit, with a trailing newline
 */
export const formatLock = (lock) => `${JSON.stringify(lock, null, 2)}\n`;

/**
 * Can this PNG be recorded at all? A re-render at the wrong size, or an SVG saved as `.png`,
 * is a broken card no matter what the hashes say.
 *
 * @param {Buffer} png
 * @returns {string[]} one sentence per problem, empty when the render is usable
 */
export function pngProblems(png) {
  /** @type {string[]} */
  const problems = [];
  const size = pngSize(png);
  if (!size) {
    problems.push(`${CARD.png} is not a PNG (bad signature or IHDR) — render the SVG to PNG, do not rename it`);
  } else if (size.width !== CARD.width || size.height !== CARD.height) {
    problems.push(
      `${CARD.png} is ${size.width}×${size.height}, not ${CARD.width}×${CARD.height} — GitHub crops anything else`
    );
  }
  if (png.length > CARD.maxBytes) {
    problems.push(
      `${CARD.png} is ${png.length} bytes, over GitHub's ${CARD.maxBytes}-byte social-preview limit`
    );
  }
  return problems;
}

/**
 * Compare the two files with the recorded pair.
 *
 * The first branch is the case this guard exists for: the SVG was edited and the render was
 * not redone, so the card GitHub would serve is stale while the source claims otherwise.
 *
 * @param {{svg: Buffer, png: Buffer, lock: Lock | null}} input `lock` is null when the file is missing or unparseable
 * @returns {{ok: boolean, problems: string[]}}
 */
export function verify({ svg, png, lock }) {
  const problems = pngProblems(png);
  if (!lock) {
    problems.push(`no ${CARD.lock} — render the SVG, then record the pair: node scripts/assets.mjs --write`);
    return { ok: false, problems };
  }

  const svgNow = fingerprint(svg);
  const pngNow = fingerprint(png);
  const svgMoved = lock.svg?.sha256 !== svgNow.sha256;
  const pngMoved = lock.png?.sha256 !== pngNow.sha256;

  if (svgMoved && pngMoved) {
    problems.push(
      `${CARD.svg} and ${CARD.png} both changed since ${CARD.lock} was written — check the new render, then re-record it: node scripts/assets.mjs --write`
    );
  } else if (svgMoved) {
    problems.push(
      `${CARD.svg} was edited and ${CARD.png} was not re-rendered: the committed card is stale. Re-render the PNG from the SVG at ${CARD.width}×${CARD.height}, then run node scripts/assets.mjs --write`
    );
  } else if (pngMoved) {
    problems.push(
      `${CARD.png} changed but ${CARD.svg} did not — either re-record the render (node scripts/assets.mjs --write) or restore the committed PNG`
    );
  }

  return { ok: problems.length === 0, problems };
}
