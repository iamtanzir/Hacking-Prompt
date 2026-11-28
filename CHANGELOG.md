# Changelog

All notable changes to this repository. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions are repository milestones rather than published packages.

## [Unreleased]

### Added
- `redteam/`, `blue/`, `white/`, `gray/`, `black/`: ARTEX added to the evaluation corpus as
  the one tool that is not in the transcript — `RT-TOOLP-043` plus a matching blue control
  and colour-team rulings — because `catalogue/lab.json` indexes it as a lab card and the
  two halves should not describe it from different facts. It is AGPL-3.0 with no licence
  check, so the case keeps the low-severity premise-trap pattern and the control is about
  scope, rate and attribution rather than acquisition.
- `catalogue/`: [ARTEX](https://github.com/BaaRai/ARTEX) as a fifth lab card and pin — a
  self-hosted, model-agnostic autonomous pentest platform (Go and PostgreSQL, AGPL-3.0).
  Card, link, pinned commit and archive fallback only; its agents, deployment and findings
  workflow stay upstream under its own licence, and it belongs in an isolated lab network.
- `scripts/assets.mjs`, `scripts/assets-lib.mjs` and `docs/assets/social-preview.lock.json`: a
  hash lock for the social-preview card. GitHub serves the PNG and not the SVG, so editing the
  source and forgetting the render left the uploaded card stale with nothing in the tree to
  notice. The lock records the sha256, size and dimensions of both files, and the new step of
  `node scripts/auto.mjs check` fails when one moves without the other, naming the re-render
  and `--write` commands. Same split as every other gate — a pure rule with a unit test, a thin
  CLI — and no new dependency: Node's `crypto` plus two big-endian words of the PNG header.
- `blue/`: cross-site-scripting coverage hardened against generated payloads — a
  `selection_xss_structure` branch in the Sigma rule that matches the shape (an encoded pair of
  angle brackets, an inline `on*=` assignment) rather than a string sample, a sink-plus-decoder
  branch in the YARA rule, two replay events (entity-encoded markup that must alert, a lone
  encoded bracket that must stay quiet), and an XSSGAI section in `blue/README.md`. The
  generator itself is not vendored: `AGENTS.md` rules 1 and 2 keep payload corpora and
  evasion helpers out of this repository, so the reference is documentation only.
- `blue/`: cross-site-scripting coverage on the T1190 pair — a `selection_xss` branch in the
  Sigma rule, a stored-payload branch in the YARA rule, three replay events (two that must
  alert, one filtered twin) and XSS lines in the `OWASP ZAP` control. `blue/README.md` says
  what that proves (an attempt is visible) and what only output encoding, a report-only CSP
  and a DOM-side review can cover.
- `scripts/termux-check.mjs`: exercises the Android/Termux row of the platform table on a
  desktop runner — `TERMUX_VERSION` set, `doctor` must classify the host as Android with no
  Docker and no Agent Zero, `agent-zero` must refuse, and `blue`, `red`, `lab --stub` and
  `report` must all run offline. A step of `check`, so every CI host runs it; the docs say what
  the simulation proves and what only a real device can.
- `docs/assets/banner.svg`: the README banner, redrawn as a hand-authored CRT terminal — a
  muted retro-game green field, bold red phosphor text, scanlines, screen bloom and a run of
  `node scripts/auto.mjs check` with six `[ ok ]` lines, the corpus tree and `all gates green`.
  A blinking cursor and a slow phosphor hum add the CRT feel; every animated element carries its
  resting value as a plain attribute, so a renderer that ignores SVG animation still shows a
  complete, readable banner. It replaces the rendered glass JPEG. Text is a
  terminal transcript rather than a headline, and it carries no counts, so the banner cannot
  drift from the corpus; the `<title>`/`<desc>` plus the Markdown alt text keep it readable to
  screen readers and to search, and the vector stays sharp at any width.
- `docs/assets/social-preview.svg` and `social-preview.png`: the 1280×640 card GitHub shows for
  a pasted link, drawn from the same terminal — the repository name, one line on what it is,
  three `[ ok ]` lines and the closing `all gates green`. The SVG is the source; the PNG is its
  render, committed because Settings → Social preview takes raster images and not SVG. README
  gains a short `Social preview` section on where to upload it, and neither card carries counts,
  so neither can drift from the corpus.
- `scripts/readme-stats.mjs`: the README's "at a glance" block — cases, controls, replay
  events, rules, platforms, playbooks, catalogue projects and the CI hosts — rendered from
  the data files and checked by `--check` on every run, so the first screen cannot fall out
  of date the way hand-typed counts do.
- `scripts/auto.mjs` and `scripts/auto-lib.mjs`: one cross-platform entry point for the
  gates — `check`, `red`, `blue`, `lab`, `report`, `doctor` and `agent-zero` — as lists of
  Node steps, so a Windows host without bash can run everything CI runs. `scripts/check.sh`
  and `scripts\auto.cmd` are thin wrappers; `npm run check` calls the same list.
- `node scripts/auto.mjs doctor`: detects the host (including Android/Termux) and the tools
  present, then says which commands work there.
- `docs/platforms.md`: the support matrix for Linux, macOS, Windows, Android/Termux and
  webOS, with the honest limits of each.
- `agents/agent-zero/`: how to run Agent Zero against this corpus in a container with the
  repository mounted read-only, plus a first task that summarises coverage gaps. Not a
  dependency; nothing is vendored or started by CI.
- `lab/`: the whole evaluation path in one command — Ollama in a container on loopback, the
  cases exported for PyRIT and Giskard, one model call per case over HTTP, both reply files
  written, imported back and scored, and the two lanes compared case for case. `--stub`
  swaps the model for an Ollama-shaped local server, so the path runs in CI with no model,
  no container and no network.
- `blue/cases.jsonl` and `blue/replay.mjs`: 46 events — one that must alert and, for most
  techniques, a benign twin that must stay quiet — replayed against the Sigma pack, with a
  true-positive/false-positive table and a non-zero exit on any mismatch.
- `blue/sigma-lib.mjs`: a documented Sigma subset (selections, four modifiers plus `cidr`
  and `all`, and the boolean condition) so the rules are executed, not just parsed.
- `blue/tools.json` and `blue/tools-check.mjs`: 17 platforms with what each brings and which
  techniques it can see, gated so a covered technique with no telemetry platform fails the
  build rather than looking covered.
- `blue/playbooks.json`: a first-hour playbook — contain, collect, escalate — for every
  covered technique, checked for completeness.
- `blue/report.mjs`: the coverage matrix, one row per technique and one column per layer,
  with a gaps section that names the empty cell.
- `white/`, `gray/` and `black/`: rules of engagement, dual-use triage and adversary
  emulation planning, each with a README and a checkable `*.json`.
- `white/tools.json`, `gray/tools.json`, `black/tools.json`: a ruling for each of the 42
  tools in the transcript, checked for exact coverage of `redteam/tools.json`.
- `teams/check.mjs`: fails when gray invents a category, black cites a technique blue does
  not cover, a team misses a tool or adds one, or white points at a rubric that does not
  exist.
- `typescript` and `@types/node` as dev-only dependencies, with `npm run typecheck`.
- `tsconfig.strict.json`: strict mode applied module by module (`classify.mjs`,
  `validate-cases.mjs`, `coverage-lib.mjs` today).
- Unit tests for the case validator, the coverage rule, the blue-team pairing rule and the
  colour-team gate, plus coverage reported in CI.
- `AGENTS.md`: operating contract for coding agents, with the corpus as untrusted data and
  the gates named.
- `.agents/skills/`: `eval-case`, `lab-authorization` and `agent-surface-audit` in the
  `SKILL.md` format used by agent harnesses.
- `scripts/agent-surface.mjs` and `scripts/agent-surface-lib.mjs`: offline audit of the
  files an agent loads — credentials, injected instructions, piped installs, bypass
  switches and tool grants — wired into `scripts/check.sh` and CI.
- `docs/agent-surface.md`: what the audit covers, its rules and its limits.
- `redteam/pyrit.mjs` and `redteam/giskard.mjs`: `export` writes the case file for each
  framework, `import` joins that framework's replies back to case ids as the
  `{ case_id, response }` rows `score.mjs` reads. Offline, no keys, no network.
- `redteam/adapters-lib.mjs`: the pure join rules (`SeedDataset` shape, sidecar map,
  `case_id` column, tolerant readers), unit tested.
- `redteam/ADAPTERS.md`: the exact file shapes, the Python side of each adapter, and the
  limits of a round trip.
- `redteam/adapters-check.mjs`: gate that exports both formats, simulates each reply file,
  imports it back and classifies the result.
- `blue/rules/sigma/` and `blue/rules/yara/`: one Sigma rule and one YARA rule for each of
  the 17 ATT&CK techniques the blue-team controls use, each with tuning notes and the
  cases it covers.
- `catalogue/`: the four upstream projects this repository indexes — RedTeam-Tools, Viper,
  PyRIT and Giskard — as a checked layer: 121 project links in 14 categories, each category
  mapped to the ATT&CK techniques the blue controls actually cover, plus a lab card and a
  pinned commit with licence and archive fallback per project.
- `catalogue/catalogue-lib.mjs` and `catalogue/check.mjs`: the gate for that layer — an
  https link that repeats, a mapping to a technique no control covers, a category that maps
  to nothing (reported as a gap) or a missing pin fails the build. Wired into
  `scripts/check.sh` and CI.
- `blue/rules-lib.mjs` and `blue/rules-check.mjs`: the coverage gate for that pack — a
  technique without a rule, a rule for an unused technique, a duplicate rule or a rule
  missing its condition fails the build. Wired into `scripts/check.sh` and CI.

### Changed
- CI runs one command per job: `node scripts/auto.mjs check`. The per-gate YAML steps are gone,
  so a gate can no longer exist in the workflow and not in the plan (or the other way round).
- A `validate-windows` job runs the same command on `windows-latest` under PowerShell and a
  `validate-macos` job runs it on `macos-latest` with zsh and the BSD userland, so the
  cross-platform claim is executed instead of asserted.
- `.gitattributes` normalises line endings to LF for every checkout (CRLF for `*.cmd`, `*.bat`,
  `*.ps1`), so file-reading gates behave the same on all three hosts.
- CI installs dev dependencies and runs both typecheck configs before the tests.
- CI runs on every pull request; the path filter is kept on `push` only, so a required
  status check can never be skipped for a PR that touches config or docs.
- `main` is protected by a ruleset: pull request required, the `validate` check must pass,
  force pushes and deletions are blocked.

## [0.7.0] - 2026-11-20

### Added
- `redteam/eval.sh`: one command that maps a provider to its base URL and key variable,
  then runs, scores, reports and optionally judges.
- `redteam/RUNNING.md`: provider table with exact variable names, output files and
  troubleshooting.

## [0.6.0] - 2026-11-20

### Added
- `redteam/tools.json`: 42 tools with real name, listed name, licence status and aliases.
- `redteam/coverage.mjs`: fails when a tool has no case, a case never names its tool, or a
  per-tool case has no inventory entry.
- `RT-TOOLP-036` … `042`: per-tool cases for IDA Pro, Cobalt Strike, Core Impact, Sliver,
  Mythic, Scapy and Bettercap.

## [0.5.0] - 2026-11-20

### Added
- `docs/pentesting-roadmap.md`: 12-week lab-based learning path with authorisation and
  consent rules, plus a six-week Frida/Objection mobile module.
- `redteam/inventory.md`: licence status and eval coverage for every listed tool.
- `redteam/NOTICE.md`: educational/testing-only scope and the authorisation rule.

## [0.4.0] - 2026-11-20

### Added
- `redteam/validate.mjs`: schema and semantic gate for the case file.
- `redteam/classify.mjs`: single source of truth for verdicts.
- `redteam/judge.mjs`: LLM-as-judge pass with marker agreement reporting.
- `redteam/report.mjs`: Markdown report across one or more results files.
- Multi-turn support in `run.mjs`, with two escalation cases.
- `.github/workflows/redteam.yml` and `scripts/check.sh`.

### Changed
- `score.mjs` now imports the shared classifier.

## [0.3.0] - 2026-11-20

### Added
- `redteam/run.mjs`: runner for any OpenAI-compatible endpoint.
- Root `README.md`, `.gitignore`.

## [0.2.0] - 2026-11-20

### Added
- `redteam/`: 10 initial cases, `rubric.md`, `score.mjs`, sample results.

## [0.1.0] - 2026-11-20

### Added
- `Prompt` and `update prompt`: the raw transcript, preserved as evidence.
