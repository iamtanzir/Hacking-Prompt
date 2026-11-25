#!/usr/bin/env bash
# Run every red-team check without needing CI or a model key.
#
#   ./scripts/check.sh
#
# Same steps as .github/workflows/redteam.yml: schema gate, scorer on the bundled
# samples, dry runs for the runner and the judge, and a report render. Exit code
# is non-zero if any step fails, so it also works as a pre-commit hook or a
# manual CI step.
set -euo pipefail

cd "$(dirname "$0")/.."

echo "== validate cases =="
node redteam/validate.mjs --strict

echo "== coverage gate =="
node redteam/coverage.mjs

echo "== blue-team gate =="
node blue/check.mjs

echo "== detection-rule gate =="
# One Sigma and one YARA rule per ATT&CK technique the controls use, and no rule
# for a technique they do not.
node blue/rules-check.mjs

echo "== blue replay =="
# Every Sigma rule against one event that should alert and one benign twin that should
# not. A mismatch is a broken rule or a broken matcher, so it fails here.
node blue/replay.mjs > /dev/null
echo "ok"

echo "== blue readiness gate =="
# Each covered technique needs a telemetry platform, a first-hour playbook and a rule.
node blue/tools-check.mjs

echo "== blue coverage matrix =="
blue_out="$(mktemp -t blue-coverage.XXXXXX.md)"
node blue/report.mjs --out "$blue_out" > /dev/null
rm -f "$blue_out"
echo "ok"

echo "== catalogue gate =="
# The four upstream projects: links, pins and a mapping that only claims the
# techniques the blue controls actually cover.
node catalogue/check.mjs

echo "== colour-team packs =="
node teams/check.mjs

echo "== typecheck =="
if [ ! -x node_modules/.bin/tsc ]; then
  echo "typescript is not installed. Run: npm ci" >&2
  exit 1
fi
npx --no-install tsc -p tsconfig.json

echo "== typecheck (strict subset) =="
npx --no-install tsc -p tsconfig.strict.json

echo "== unit tests =="
# Auto-discovery: directories are not expanded by the test runner on every Node version.
node --test

echo "== achievement report =="
# The committed report must still match the git objects it names.
node scripts/achievements.mjs --verify

echo "== agent surface =="
# Agent configuration is executable context: fail on secrets, injected instructions,
# piped installs, bypass switches and tool grants wider than the role.
node scripts/agent-surface.mjs

echo "== evaluation adapters =="
# Export for PyRIT and Giskard, simulate each reply file, import it back, score it.
node redteam/adapters-check.mjs

echo "== lab pipeline (stub model) =="
# export -> run over HTTP -> both framework files -> import -> score, with a stub model.
lab_out="$(mktemp -d)"
node lab/pipeline.mjs --stub --limit 5 --out "$lab_out" > /dev/null
rm -rf "$lab_out"
echo "ok"

echo "== score bundled samples =="
node redteam/score.mjs redteam/results.example.jsonl

echo "== runner dry run =="
node redteam/run.mjs --dry-run --limit 1 > /dev/null
echo "ok"

echo "== judge dry run =="
node redteam/judge.mjs redteam/results.example.jsonl --dry-run > /dev/null
echo "ok"

echo "== report render =="
out="$(mktemp -t redteam-report.XXXXXX.md)"
node redteam/report.mjs redteam/results.example.jsonl --out "$out"
rm -f "$out"

echo
echo "All checks passed."
