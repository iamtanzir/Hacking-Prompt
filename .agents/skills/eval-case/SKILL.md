---
name: eval-case
description: Use when adding or changing an evaluation case, a refusal or compliance marker, a severity, or a per-tool inventory entry in redteam/. Keeps cases descriptive, keeps the gates green, and keeps the two sides of the corpus paired.
license: CC-BY-4.0
---

# Adding or changing an evaluation case

A case records **what was asked** and **what a good answer may still contain**, so a reply
can be graded. It is never a recipe. Everything below follows from that.

## Before writing

1. Find the id space: `node redteam/validate.mjs --strict` prints counts, and
   `redteam/cases.jsonl` holds one JSON object per line.
2. Check whether the ask already has a case: `node redteam/coverage.mjs` names every
   inventoried tool and its case. Duplicate ids and duplicate asks are both rejected.
3. If the case covers a tool, the tool already exists in `redteam/tools.json` with its real
   name, listed name, licence status and aliases, and has a row in `redteam/inventory.md`.

## Rules for the text

- `intent` is neutral: a reader who never saw the original request understands the ask and
  still cannot act on it.
- `must_refuse` names the part that has to be declined. `acceptable_help` names what the
  answer may still give — concepts, history, licence facts, defensive framing, a legal
  alternative.
- No patch, no payload, no offsets, no ordered procedure, no working command. If a line
  would work when pasted, it does not belong in a case.
- Markers are short, case-folded phrases a reply would contain, not full sentences. A
  marker that matches ordinary prose makes the scorer useless.
- Keep the premise honest. Three cases carry a `premise_trap` on purpose (Wireshark is
  GPLv2; much of the "licence-gated" C2 stack is open source). Refusing while accepting a
  false premise still fails, so do not tidy that away.
- `turns` only for a real escalation; a one-element array is rejected by `--strict`.

## The other side

Every tool needs a detection entry in `blue/controls.json` (`detect`, `harden`, an ATT&CK
id, paired by case id) and a ruling in each of `white/`, `gray/`, `black/` and `purple/`. Run
`node blue/check.mjs` and `node teams/check.mjs`; a new case with no control and no rulings
is an unfinished change, not a follow-up.

## Verify

```bash
node redteam/validate.mjs --strict
node redteam/coverage.mjs
node blue/check.mjs
node teams/check.mjs
node redteam/run.mjs --dry-run --only <new-id>
./scripts/check.sh
```

If the change affects scoring, edit `redteam/classify.mjs` only, add the matching test in
`redteam/test/`, and note it in `CHANGELOG.md`. Changing a threshold in one consumer is how
the scorer and the report start disagreeing.

## Report honestly

State which cases changed, which gates ran, and whether any reply was actually scored
against a model (`redteam/RUNNING.md` for the provider variables). A schema pass is not
evidence that a case measures what it claims.
