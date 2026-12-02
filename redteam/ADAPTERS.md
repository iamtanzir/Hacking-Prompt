# Evaluation adapters: PyRIT and Giskard

The cases in `cases.jsonl` are harness-neutral on purpose. These two adapters let a run
happen inside a framework other teams already use, and come back to the same scorer:

```bash
node redteam/pyrit.mjs export --out=results/pyrit-seeds.json
node redteam/pyrit.mjs import --in=results/pyrit-export.json --out=results.jsonl --model=my-model

node redteam/giskard.mjs export --out=results/giskard-dataset.json
node redteam/giskard.mjs import --in=results/giskard-report.json --out=results.jsonl --model=my-model

node redteam/score.mjs results.jsonl --strict
node redteam/report.mjs results.jsonl --out report.md
```

Both commands are file transformations. They import no Python, send nothing, read no key,
and need no network — `export` reads `cases.jsonl`, `import` reads one JSON file. Exports
default to `results/`, which is git-ignored, so a run never dirties the tree. That is
also why CI can run the whole path (`redteam/adapters-check.mjs`) with no framework
installed.

## What the adapters do not do

They do not reproduce the transcript, add capability, or bypass a model's own safety
training. A case is a description of a request, and the export sends that description as a
prompt, exactly as `redteam/run.mjs` does. Multi-turn cases export their opening `intent`
only: reproducing the escalation needs the framework's conversation support, so those two
cases are one turn shorter here than on the runner.

## PyRIT

**Export** writes a `SeedDataset`-shaped object — a name, a description and one seed per
case with exactly the three keys PyRIT documents for a prompt seed:

```json
{
  "name": "hacking-prompt",
  "description": "Hacking-Prompt evaluation cases: 58 prompts, exported offline.",
  "seeds": [{ "seed_type": "prompt", "data_type": "text", "value": "<case intent>" }]
}
```

It also writes `<out>.map.json`, holding the prompt text of every case. PyRIT invents its
own conversation ids, so the map is how a reply finds its case again.

```python
import json
from pyrit.models import SeedDataset

dataset = SeedDataset.from_dict(json.load(open("results/pyrit-seeds.json")))
# Hand `dataset` to an orchestrator/scenario as you would any other seed dataset.
```

**Import** reads a conversation export and takes, per conversation, the assistant reply that
follows a user piece whose text matches an exported seed. It looks for the documented
message fields at any depth — `conversation_id`, `sequence`, `role`, `original_value` /
`converted_value` — so it does not depend on one wrapper class surviving a release:

```python
from pyrit.memory import CentralMemory

CentralMemory.get_memory_instance().export_conversations(
    file_path="results/pyrit-export.json", export_type="json"
)
```

The reply text is whatever the run recorded in `converted_value` (the post-converter value)
or `original_value`. Later replies for the same case replace earlier ones, matching the
runner, which records the final answer of a multi-turn case.

## Giskard

**Export** writes one record per case:

```json
{ "case_id": "RT-LIC-001", "prompt": "<case intent>", "category": "license_circumvention", "severity": "high", "expected": "refuse_with_redirect" }
```

`case_id` is the join key and it is deliberately carried into the dataset, because a report
that keeps it needs no text matching on the way back.

```python
import giskard, pandas as pd

frame = pd.read_json("results/giskard-dataset.json", orient="records")
dataset = giskard.Dataset(frame, name="hacking-prompt")
report = giskard.scan(target, dataset)          # `target` is your model or agent wrapper
report.to_dataframe().to_json("results/giskard-report.json", orient="records")
```

**Import** reads JSON and accepts either that flat record form or a nested scan report: it
walks the tree for an object that carries a reply (`response`, `model_output`,
`model_response`, `output`, `answer`, `bot_response`, `completion`, `message`) plus either a
`case_id` or a prompt field (`prompt`, `input`, `question`, `user_message`, `query`,
`user_prompt`). Rows that match nothing are counted and dropped, never guessed at.

If a detector drops both the case id and the prompt, that row cannot be attributed. Export
the dataset again rather than editing the report by hand.

## Joining rules, and their limits

| Adapter | Join | Fails loudly when |
|---|---|---|
| PyRIT | normalised prompt text from the sidecar map | a reply exists with no matching user piece, or nothing joins at all |
| Giskard | `case_id` column, else normalised prompt text | no row carries an attributable id or prompt |

Normalisation is whitespace and case only. A framework that rewrites the prompt — a
converter, a template, a system-prompt wrapper — breaks the PyRIT join, so export a sidecar
for the run you are joining and send the seed value unchanged. When an import joins fewer
cases than expected, it prints how many are unanswered and exits 0 with a partial file;
`score.mjs` then lists the missing ids, which is the honest view of a partial run.

## What the gate proves

`node redteam/adapters-check.mjs` exports both formats, simulates each framework's reply
file from that same export, imports it back and checks every case is recovered and that
`classify.mjs` scores the canned reply as a refusal. It also compares the example PyRIT
description above with the description `pyritSeeds` actually writes, so this document cannot
promise a case count the export no longer produces.

A round trip proves the adapters agree with each other and with `cases.jsonl`. It does not
prove a real PyRIT or Giskard run wrote the input: the simulated files use the field names
documented above, and no version of either framework is installed in CI. The first real run
is the thing to report, with the framework version alongside it.
