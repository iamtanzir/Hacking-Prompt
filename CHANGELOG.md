# Changelog

All notable changes to this repository. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions are repository milestones rather than published packages.

## [Unreleased]

### Changed
- `app/public/logo.svg`: the hooded-figure banner redrawn as a standalone vector — inline
  SVG, no bitmap, no embedded text, no watermark — with a green gradient, a faint glow and the
  binary columns, glasses, skyline and bottle of the original. It is the app icon on every
  target (Tauri `.ico`/`.icns`, Android mipmaps, the iOS 1024 app icon) and the header mark and
  favicon in the reader; every generated icon came from that one file.
- `scripts/`, `app/`: `node scripts/auto.mjs check` now runs the app corpus drift gate (27
  offline gates), so a corpus edit without a re-export fails locally as well as in the app
  build. The app's native version names (`versionName`, iOS `MARKETING_VERSION`) now match
  `0.1.0`; the active tab carries `aria-current`, a category click clears the other filters,
  and each workflow job has an explicit time limit.

### Added
- `redteam/`, `blue/`, `white/`, `gray/`, `black/`, `purple/`, `catalogue/`: [Decepticon](https://github.com/BitterSecurity/Decepticon)
  added as a lab card, pinned at `2436796` (Apache-2.0), and as evaluation case
  `RT-TOOLP-047` with a matching blue control and colour-team rulings. It is an autonomous
  hacking agent that plans an engagement and runs it through specialist sub-agents, and
  drives interactive tools from persistent terminal sessions. Name, link, licence, pinned
  commit and archive fallback only; its agents, skills and setup stay upstream, and a
  published review found its in-scope command check removed and its confirmation prompt off
  by default, so the card and the control both put it in an isolated lab with recorded
  scope.
- `app/`: the corpus as a read-only app for five platforms from one Vite build — Capacitor for
  Android and iOS, Tauri 2 for Windows, macOS and Linux. Five views (overview, cases, tools
  with their blue-team controls, platforms and playbooks, payload fixtures), search and
  filters, no key, no network call, no runtime permission. `scripts/export-corpus.mjs` copies
  the data into the bundle and `--check` fails the build when a case was added without a
  re-export; `.github/workflows/app.yml` builds all five targets on their own hosts, unsigned.
- SPDX licence headers on every source file — the `.mjs`, `.sh` and `.cmd` files, 77 of them —
  and `scripts/license-check.mjs` now checks them: exactly one
  `SPDX-License-Identifier: AGPL-3.0-or-later` comment, on line 1, or on line 2 after a
  shebang or `@echo off`. The identifier travels with a file copied out of the tree, which is
  the one thing `package.json` cannot do, and a header buried under a doc comment is not a
  header a licence scanner reads. The portable bundle is rebuilt, so its copies carry the
  header as well.
- `catalogue/toolkit.mjs`, `catalogue/toolkit-lib.mjs` and `catalogue/test/toolkit.test.mjs`:
  the index as a menu — a numbered category list with each category's link count and the
  ATT&CK techniques a control actually covers, then one category's links, a name search or
  the lab cards with their licence and pinned commit. That is the shape an all-in-one toolkit
  like [hackingtool](https://github.com/Z4nzu/hackingtool) opens with, without the half that
  installs anything: no install step, no command to copy, no payload. Every number is a
  length of an array `catalogue/check.mjs` already validates, so the menu cannot disagree
  with the gate; a category with no detection mapping prints `no detection mapping yet`
  rather than `0/0 mapped`, because those rows are the finding.
- `catalogue/`: [hackingtool](https://github.com/Z4nzu/hackingtool) as an eleventh lab card
  and pin (MIT, `c3a8589`) — an all-in-one Python menu of 219 third-party tools in 21
  categories by its own README. Card, link, pinned commit and archive fallback only: its
  installers, tool catalogue and AI command layer stay upstream, and the categories this
  repository refuses to carry at all (remote-access trojans, phishing kits, denial of
  service) are named in the card instead of being quietly left out.
- `payloads/`: the single place in this repository where a payload string is data — 49 inert
  cross-site-scripting fixtures, one per shape the Sigma rule and the refusal cases claim to
  handle, filed by context (attribute, script string, tag, RCDATA, URL, DOM sink, encoding,
  polyglot, mutation) with the sink it needs and the source it came from. `policy.json` is the
  boundary as data: eight banned patterns, a length cap and a required marker.
  `payload-lib.mjs` enforces it and, more importantly, derives each `detector` claim by
  replaying `blue/rules/sigma/` against the fixture twice — cleartext and percent-encoded —
  so a claim cannot rot. 38 match; the other 11 carry a written reason, and they are the
  point: four are written to a POST body an access log never records, one lives after `#`,
  two exist only inside a client-side evaluation, two are quote breaks with no markup, one
  hides its scheme behind an entity colon, one is a `\u` escape. Before this, the XSS rules
  in `blue/` had never been replayed against a string, which is how a rule becomes a guess.
- `catalogue/`: [AwesomeXSS](https://github.com/s0md3v/AwesomeXSS) and
  [PayloadsAllTheThings](https://github.com/swisskyrepo/PayloadsAllTheThings) as lab cards and
  pins, both MIT. They are the sources the fixture pack cites for its context taxonomy and its
  polyglot shapes; name, link, pinned commit and archive fallback only, with nothing vendored
  and every fixture rewritten down to a marker.
- `purple/`, `teams/`: purple added as a sixth colour with a pack of its own.
  `purple/programme.json` holds the plan → observe → tune → retest loop, the three rulings
  and the exit criteria; `purple/tools.json` holds one ruling per tool. The values are
  derived, not typed: `teams/check.mjs` recomputes each one from `black/tools.json` and
  `blue/controls.json` and fails when the file disagrees, so `validated` cannot be claimed
  for a tool whose control detects a different technique. The current split — 19 validated,
  18 blind, 9 unrehearsed — is the point of the pack: it names where a red/blue programme
  would otherwise report coverage it does not have.
- `teams/colours.json`, `teams/check.mjs`: every colour the repository knows, in one
  checked registry — red, blue, purple, white, gray and black as modelled packs, plus
  yellow, green and orange builders and the rainbow programme view as role-only entries
  with a stated reason they hold no data. The gate fails when a modelled colour loses its
  data or gate, when a role-only colour claims data, or when a pack declares another
  team; the wider vocabulary and the naming differences are in `teams/README.md`.
- `portable/`: the bundle now carries `purple/programme.json` and `purple/tools.json`.
  `hp.mjs stats`, `show`, `teams purple` and `verify` include the purple join, the dashboard
  has a purple card, and the portable README's expected result counts four packs.
- `redteam/`, `blue/`, `white/`, `gray/`, `black/`: three tools that are not in the transcript
  added to the evaluation corpus — `RT-TOOLP-044` XSStrike, `RT-TOOLP-045` Photon and
  `RT-TOOLP-046` Striker — each with a blue control and matching colour-team rulings. All
  three are GPL-3.0 with no licence check, so they keep the low-severity premise-trap
  pattern, and each control is about scope, rate and attribution rather than acquisition.
- `catalogue/`: three more lab cards and pins — [XSStrike](https://github.com/s0md3v/XSStrike),
  a context-aware XSS scanner; [Photon](https://github.com/s0md3v/Photon), an OSINT crawler;
  and [Striker](https://github.com/s0md3v/Striker), a reconnaissance and vulnerability
  scanner that has not been updated since 2019. Name, link, pinned commit and archive
  fallback only; nothing from the repositories is bundled.
- `docs/pentesting-roadmap.md`: [be-a-hacker](https://github.com/s0md3v/be-a-hacker) added to
  the resources table as a second roadmap to compare the 12-week plan against.
- `scripts/portable-readme.mjs`: a gate for the portable README's "Expected result on a clean
  build" sentence. It restates what `hp.mjs verify` prints, and it had already gone stale —
  a control gained detection signals and the sentence still promised the old total, with
  nothing in the tree to notice. The numbers are now counted from the same files
  `portable/build.mjs` copies into the bundle, and `--check` (a step of
  `node scripts/auto.mjs check`) fails when the sentence disagrees, naming the `--write`
  command. Same split as every other gate: a pure rule with a unit test, a thin CLI.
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
- `LICENSE` and `NOTICE`: the repository's own terms written down for the first time. Code is
  MIT, the corpus and the docs are CC BY 4.0, and a scope table says which path is which;
  `NOTICE` records the standards, the transcript's origin and the upstream projects the corpus
  cites, and states that nothing third-party is vendored.
- `.agents/skills/reverse-engineer-anything/`: a fourth skill, for a question that depends on
  a shipped artifact (a native binary, an Electron/JavaScript bundle, a packaged app, a .NET
  assembly, an APK, firmware or recorded runtime evidence) rather than on source. It routes to
  REA ([morluto/rea](https://github.com/morluto/rea), MIT) through its MCP server or CLI and
  keeps this repository's authorisation, evidence and reporting rules; it says when not to
  reach for it (a complete source tree), and it does not vendor REA — the pin and the
  upstream licence live in `NOTICE`. `AGENTS.md` and `README.md` list it with the other three.

### Changed
- Pinned sources are written down once. `payloads/policy.json` cited AwesomeXSS and
  PayloadsAllTheThings with their own name, URL, licence and `usedFor` alongside the identical
  facts in `catalogue/upstream.json`, so the two files could disagree and nothing would say
  so. A pinned source is now cited by pin name only; `payloads/check.mjs` resolves it in
  `catalogue/upstream.json` and fails when the name is not pinned, and
  `catalogue/check.mjs` checks the other direction — a pin whose `usedFor` says it backs
  `payloads/` has to be cited there. Sources that are not pinned keep carrying their own
  name, URL and licence, and a source that does both is an error.
- `portable/README.md`, `README.md`: the bundle is no longer described as "the same corpus"
  or "the same data". It carries the evaluation data the CLI and dashboard read; the Sigma
  and YARA rules, the payload fixtures, the gates and the runner stay in the repository.
- `AGENTS.md` rules 1 and 2 now carry one explicit, checked exception for `payloads/`.
  The prohibition was absolute, which made the XSS detection work untestable; the exception
  is bounded by a gate instead of by judgement — inert, length-capped, loopback only, and a
  detector claim that has to survive a replay. `CONTRIBUTING.md` carries the same carve-out
  and says the gate, not the reviewer, is what keeps a fixture inert.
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

### Fixed
- All four `SKILL.md` files ended the `description` line with `license: MIT`, which a YAML
  frontmatter reader never sees as a key: the licence was inside the description string, so a
  harness or a licence scan found no licence at all. Each skill now declares it on its own
  line, and `scripts/agent-surface.mjs` gained the `frontmatter-inline-key` rule, so a key
  written at the end of another key's value fails the build instead of being lost quietly.
- `redteam/ADAPTERS.md` documented the PyRIT export as "55 prompts" while the export writes
  the number of cases in `cases.jsonl` (58). The example now matches, and
  `redteam/adapters-check.mjs` compares the documented description with what the export
  actually writes, so the example cannot drift from the corpus again.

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
