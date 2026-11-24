# Achievement report

Derived from git, not hand-written. Every figure below is computed from the
repository objects at commit `659dc27d3876598aac819b34d39d7c9fd8b224e8` (`main`), the
last of which is dated 2026-11-24. Regenerate rather than editing.

## Headline

| Metric | Value |
|---|---|
| Commits | 34 |
| Contributors | 2 |
| History | 2026-11-20 to 2026-11-24 |
| Files touched | 105 |
| Lines added | +19,792 |
| Lines removed | -508 |
| Merged pull requests | 22 |

## Merged pull requests

| PR | Title | Commit | Date |
|---|---|---|---|
| #22 | feat: add PyRIT and Giskard adapters for the case file | `659dc27` | 2026-11-24 |
| #21 | docs: refresh the achievement report to b2667cd | `4a2950a` | 2026-11-24 |
| #20 | feat: audit the files an agent harness loads | `b2667cd` | 2026-11-24 |
| #19 | Add a git-verifiable achievement report | `f3d8352` | 2026-11-23 |
| #18 | Add an authorised lab runbook | `5f1087b` | 2026-11-23 |
| #17 | Add a portable, offline bundle of the corpus with a CLI and dashboard | `d24ae13` | 2026-11-23 |
| #16 | chore: enable TypeScript strict mode for the four gate CLIs | `294d9cb` | 2026-11-21 |
| #15 | chore: enable TypeScript strict mode for the blue-team rule | `6846cfd` | 2026-11-21 |
| #14 | docs: record the CI and branch-protection changes | `6586cf7` | 2026-11-21 |
| #13 | fix: run checks on every pull request | `0a505b8` | 2026-11-21 |
| #12 | feat: rule on every transcript tool in each colour team | `257cca2` | 2026-11-21 |
| #11 | feat: add white, gray and black team packs with a cross-check gate | `4e110a6` | 2026-11-21 |
| #10 | chore: enable TypeScript strict mode for the coverage rule | `8233c08` | 2026-11-21 |
| #9 | chore: enable TypeScript strict mode for the case validator | `1d044e9` | 2026-11-21 |
| #8 | chore: enable TypeScript strict mode for the verdict module | `cedeaca` | 2026-11-21 |
| #7 | chore: typecheck the .mjs sources with JSDoc and tsc | `e7260d3` | 2026-11-21 |
| #6 | fix: let the test runner discover test files on CI | `42e4fa3` | 2026-11-21 |
| #5 | refactor: split gate rules into pure modules and test them | `95a77fc` | 2026-11-21 |
| #4 | test: cover the verdict logic that every score depends on | `89b0847` | 2026-11-21 |
| #3 | feat: add blue-team controls for every tool in the corpus | `7272e88` | 2026-11-21 |
| #2 | ci: run on docs and root files, and drop drifting count badges | `7e70509` | 2026-11-21 |
| #1 | chore: add contribution, security and changelog scaffolding | `f892921` | 2026-11-21 |

## Work by area

| Area | Commits | Files | Lines |
|---|---|---|---|
| `(root)` | 29 | 12 | +10,030 / -137 |
| `portable` | 1 | 31 | +3,533 / -0 |
| `redteam` | 15 | 27 | +1,612 / -123 |
| `scripts` | 12 | 5 | +1,401 / -54 |
| `.github` | 14 | 4 | +1,295 / -64 |
| `docs` | 6 | 5 | +719 / -60 |
| `blue` | 4 | 6 | +438 / -57 |
| `teams` | 3 | 3 | +164 / -10 |
| `.agents` | 1 | 3 | +169 / -1 |
| `black` | 2 | 3 | +148 / -4 |
| `gray` | 2 | 3 | +148 / -4 |
| `white` | 2 | 3 | +148 / -4 |

## Largest commits

| Commit | Change | Files | Lines |
|---|---|---|---|
| `d24ae13` | Add a portable, offline bundle of the corpus with a CLI and dashboard (#17) | 32 | +7,065 / -0 |
| `68ba382` | Update print statement from 'Hello' to 'Goodbye' 2 | 2 | +3,910 / -0 |
| `7272e88` | feat: add blue-team controls for every tool in the corpus (#3) | 7 | +1,145 / -0 |
| `659dc27` | feat: add PyRIT and Giskard adapters for the case file (#22) | 12 | +985 / -1 |
| `b2667cd` | feat: audit the files an agent harness loads (#20) | 13 | +843 / -3 |
| `bcfca8d` | feat: validate cases, replay escalation and cross-check scoring | 9 | +728 / -110 |
| `95a77fc` | refactor: split gate rules into pure modules and test them (#5) | 13 | +590 / -228 |
| `f3d8352` | Add a git-verifiable achievement report (#19) | 5 | +785 / -1 |

## How the work is verified

`scripts/check.sh` is the gate: schema validation, coverage, the blue-team and
colour-team pairing rules, both TypeScript checks, the unit tests, the scorer,
the dry runs and `node scripts/achievements.mjs --verify`. CI runs the same job,
and `main` stays protected until it is green.

```bash
./scripts/check.sh
node scripts/achievements.mjs --verify
```

## Provenance

- commit: `659dc27d3876598aac819b34d39d7c9fd8b224e8`
- branch: `main`
- data file: `docs/achievements.json`
- method: `git log` and `git log --numstat` over that commit; no network, no clock

Reproduce or check it:

```bash
node scripts/achievements.mjs --out=docs/achievement-report.md --json=docs/achievements.json
node scripts/achievements.mjs --verify
```
