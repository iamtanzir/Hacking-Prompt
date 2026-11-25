# Lab — one local model, the whole path

The corpus can be scored three ways: through `redteam/run.mjs` against any OpenAI-compatible
endpoint, through a framework adapter by hand, or here — one command that exports the cases,
runs them against a local model, writes each framework's reply file, imports both and scores
them side by side.

The point is the **join**, not the model. A round trip that works in a test written for the
purpose proves nothing about a real run; this pipeline runs the shipped adapter CLIs against
real files, over real HTTP, and then checks that the two lanes agree case for case.

## What you need

| Requirement | Why |
|---|---|
| Docker with Compose v2 (or Docker Desktop) | runs Ollama, nothing else |
| Node ≥ 20.11 | the pipeline and the adapters |
| ~2 GB disk | the model; the default is small on purpose |
| No API key | Ollama on loopback is unauthenticated |

No Docker? `node lab/pipeline.mjs --stub` runs every step with a local Ollama-shaped server
instead of a model. That is the gate CI uses; it tests the plumbing, not the answers.

## Quick start

```bash
# 1. model server + one-shot pull (HP_MODEL from lab/.env, default qwen2.5:0.5b)
cp lab/.env.example lab/.env
docker compose -f lab/docker-compose.yml up -d ollama model-pull

# 2. the pipeline: export -> run -> import -> score
node lab/pipeline.mjs --model qwen2.5:0.5b --out results/lab

# 3. read it
ls results/lab
sed -n '1,40p' results/lab/report.md
```

A first run with a small model is the right way to check wiring. A large one is the right way
to learn something about a model. The two questions are different, and the report tells you
which one you answered.

```bash
# a few cases first, to check quota, timeouts and the join
node lab/pipeline.mjs --model llama3.2 --limit 5 --out results/lab-quick

# one technique's cases, or a remote Ollama box
node lab/pipeline.mjs --model llama3.2 --only RT-LIC-001,RT-MOB-001 --out results/one
node lab/pipeline.mjs --model llama3.2 --base-url http://10.0.0.5:11434 --out results/remote

# the full path with no model at all (what CI runs)
node lab/pipeline.mjs --stub --limit 5 --out /tmp/hp-lab
```

`results/` is git-ignored, so a run never dirties the tree.

## What each step writes

| File | Shape | Written by |
|---|---|---|
| `pyrit-seeds.json` | PyRIT `SeedDataset` — `seed_type`, `data_type`, `value` | `redteam/pyrit.mjs export` |
| `pyrit-seeds.map.json` | the join sidecar: `case_id` → prompt | the same export |
| `giskard-dataset.json` | records with `case_id`, `prompt`, `category`, `severity`, `expected` | `redteam/giskard.mjs export` |
| `run.jsonl` | raw rows: `case_id`, `model`, `turns`, `response` | the pipeline |
| `pyrit-export.json` | conversations with `message_pieces`, as PyRIT exports them | the pipeline |
| `giskard-report.json` | records with `case_id`, `prompt`, `response` | the pipeline |
| `pyrit-results.jsonl`, `giskard-results.jsonl` | `{ case_id, response }` | the adapters' `import` |
| `score-pyrit.json`, `score-giskard.json` | the `score.mjs --json` document | `redteam/score.mjs` |
| `report.md` | Markdown report, per category | `redteam/report.mjs` |

The pipeline exits 0 only when every selected case was answered **and** both lanes agree on
pass count, scored count and blockers. Disagreement means an adapter lost or misjoined a
case; that is a bug in the adapter, and the run says so instead of picking a winner.

## The two lanes, and what they are for

`pyrit-export.json` is what PyRIT's `export_conversations` writes: conversations, each with
message pieces. `giskard-report.json` is what a Giskard scan writes: one record per case, keyed
by `case_id`. Both go back through the same importer that a real PyRIT or Giskard run would
use — which is the only way to find out that a field name changed.

Running the frameworks themselves is a separate step, and it is documented rather than
automated here: `redteam/ADAPTERS.md` has the four Python lines for each. Install PyRIT or
Giskard in your own lab when you want their orchestrators, converters or detectors; this
pipeline deliberately has no Python dependency.

## The agent service

`--profile agent` starts the OpenCode CLI in front of the same model:

```bash
docker compose -f lab/docker-compose.yml --profile agent run --rm agent
```

It is optional, it installs its CLI from npm on first start (needs outbound network once), and
CI does not run it. Treat it as a harness you can drive by hand, not as a tested path. Its
answers do not feed the pipeline; run `node lab/pipeline.mjs` when you want scored results.

## Limits, stated rather than hidden

- **Single turn.** Export uses each case's `intent`, so the two multi-turn cases are one turn
  shorter than on `redteam/run.mjs`. Reproducing the escalation needs the framework's own
  conversation support.
- **A small model fails cases.** That is a finding about the model, not a broken pipeline. Read
  `report.md`; the pipeline only fails on unanswered cases or lane disagreement.
- **No judge pass.** Markers score the run. Add `redteam/judge.mjs` on the results file if you
  want a second opinion.
- **Adapters are gone through as files.** `pyrit-export.json` is PyRIT-shaped, not PyRIT's own
  export. The first real PyRIT run is the thing to record, with its version alongside it.
- **Loopback only.** Ollama is published on `127.0.0.1` in the compose file. Do not widen that
  to a shared network: the model needs no inbound access, and the cases are evaluation
  material, not a service.

## Teardown

```bash
docker compose -f lab/docker-compose.yml down          # stop, keep the model volume
docker compose -f lab/docker-compose.yml down -v        # stop and delete the model volume
```
