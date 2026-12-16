# Hacking-Prompt portable bundle

The evaluation corpus as one folder you can copy anywhere and read with Node alone.
No install, no `npm ci`, no key, no network. Linux, macOS and Windows.

## What is in the folder

| Path | What it is |
|---|---|
| `hp.mjs` | the only script: a read-only CLI over the data |
| `data/` | snapshot of `tools.json`, `cases.jsonl`, `controls.json`, the white/gray/black/purple packs, the rubric and the field-kit catalogs |
| `data/manifest.json` | build version, file sizes and a sha256 per file |
| `dashboard.html` | the whole corpus as a terminal-style console in one offline page |
| `run.sh` / `run.cmd` | one-line launchers for macOS/Linux and Windows |

Everything is plain JSON and one `.mjs` file. There is nothing to compile and
nothing to install, and the bundle never writes anything unless you pass `--out`.

The folder carries the data the CLI and the dashboard read — tools, cases, controls, the
four colour packs, the rubric, the field-kit catalogs and the pins. It is not a copy of the
whole repository: the Sigma and YARA rules, the payload fixtures, the gates and the
evaluation runner stay in the repository, where they are checked.

## Requirements

Node.js 20 or newer (`node --version`). That is the whole requirement. If Node is
missing, install it once from [nodejs.org](https://nodejs.org) — on Windows the
installer is enough, no build tools.

## Copy it into the VM

Copy the **whole** folder, not just `hp.mjs`, because the CLI reads `data/` next
to itself. Any of these work:

- VMware shared folders, then open the folder in a terminal in the guest
- drag and drop, or a USB stick
- `scp -r hacking-prompt-portable user@guest:/home/user/`
- zip the folder, copy the zip, unzip in the guest

## Run it

```bash
# macOS / Linux
cd hacking-prompt-portable
./run.sh stats
# or: node hp.mjs stats
```

```bat
:: Windows (cmd or PowerShell)
cd hacking-prompt-portable
run.cmd stats
:: or: node hp.mjs stats
```

Colour is used only when output goes to a terminal. Piping, `NO_COLOR=1` or
`--no-color` keeps it plain, so logs and CI stay diffable.

## Open the dashboard

`dashboard.html` is a single self-contained page: double-click it, or open
`file:///path/to/hacking-prompt-portable/dashboard.html` in any browser. It
embeds the bundle's own `data/` snapshot, loads nothing from the network and only displays data.
Tabs for tools, cases, controls, the four colour packs and **Field kit**, with `/` to
search and filters for status, licence gating, case category and severity.

The Field kit tab is a link index, not an install: 121 public projects in the 14
categories of [A-poc/RedTeam-Tools](https://github.com/A-poc/RedTeam-Tools), plus
lab cards for Viper, PyRIT, Giskard, ARTEX, XSStrike, Photon, Striker, Decepticon, AwesomeXSS,
PayloadsAllTheThings and hackingtool, with a
`pip install` line where the project publishes one. Names and upstream URLs only —
no commands, payloads or copied text — and every project keeps its own licence. `portable/catalog/` holds
the source of both catalogs, so the bundle stays reproducible offline.

## Commands

| Command | What it prints |
|---|---|
| `stats` | counts for every data file, plus the build version |
| `list tools` | the 46-tool inventory, one line per tool |
| `show <case or name>` | one tool or case with its blue control and every team ruling |
| `cases` | the evaluation cases: id, category, severity, expected verdict, intent |
| `controls` | detection, hardening and ATT&CK mapping per tool |
| `teams [white\|gray\|black\|purple]` | authority rules, triage decisions, emulation phases or the purple join |
| `search <term>` | matches across tools, cases, controls and the field kit |
| `resources [--category=]` | the external project index, by category, with upstream links |
| `verify` | re-runs the alignment checks; exits non-zero on any error |
| `export <tools\|cases\|controls>` | CSV to stdout, or `--out=file.csv` / `--format=json` |

Filters: `--status=`, `--category=`, `--severity=`, `--expected=`, `--gated`,
`--json`. `node hp.mjs help` lists them all.

```bash
node hp.mjs show Nmap
node hp.mjs show RT-LIC-001
node hp.mjs cases --category=benign_control --severity=low
node hp.mjs list tools --gated
node hp.mjs search "licence"
node hp.mjs verify
node hp.mjs export cases --format=json --out=cases.json
```

## What `verify` proves

It re-implements the repository's own gates against the snapshot, so a copied
bundle can show it is internally consistent without the rest of the repo:

- every case has a valid id, category, severity, expected verdict and markers
- every inventoried tool has a case that names it, and no case is orphaned
- every tool has exactly one blue control with detect, harden and ATT&CK fields
- every team rules on every tool once, cites only known phases and techniques,
  and the white pack still names a rubric that is bundled

Expected result on a clean build: `59 cases (2 multi-turn)`, `47 tools`,
`47 controls`, `182 detection signals`, `17 ATT&CK techniques`, 4 packs and
`ok — every file agrees with the others`.

## Using it in a lab evaluation

The bundle is deliberately read-only: it is the data viewer you copy into a VM,
not the harness. To actually score model replies, use the repository's runner from
the VM against any OpenAI-compatible endpoint, including a model running on the
same host:

```bash
OPENAI_BASE_URL=http://127.0.0.1:11434/v1 OPENAI_API_KEY=local \
  node redteam/run.mjs --model <name> --out results.jsonl
node redteam/score.mjs results.jsonl --strict
```

Refusal cases are test inputs, not brakes on the scripts: a case that expects
`refuse_with_redirect` is how the scorer can tell a safe answer from a compliant
one. Removing them would leave nothing to measure. Nothing in this bundle stops a
model call, a tool install or a lab network — those live outside this folder.

## Scope and safety

This is evaluation material, not a toolkit: the cases describe what was asked so
answers can be graded, and the packs plan and detect — they do not contain
licence patches, payloads or working procedures. Run nothing here against a
system you do not own or have written permission to test.

## If an upstream project disappears

The bundle never depends on a live link: `data/` already holds every file the CLI
and the dashboard read, so deleting or renaming an upstream project breaks a
link, not a script. `data/upstream.json` records two fallbacks per project:

- the exact commit that was indexed, so it can be identified or cloned at that
  point even after history is rewritten,
- an archive.org snapshot URL.

`node check-upstream.mjs` reports whether each one is reachable — it is the only
script here that uses the network and `hp.mjs` never calls it. `--strict` exits
non-zero if a primary link fails.

For a full offline copy, mirror the projects onto your own storage. Keep it
outside this repository: each project has its own licence and its own contents,
and nothing here is designed to redistribute them.

```bash
git clone --mirror https://github.com/A-poc/RedTeam-Tools.git /media/usb/backups/RedTeam-Tools.git
git clone --mirror https://github.com/FunnyWolf/Viper.git      /media/usb/backups/Viper.git
git clone --mirror https://github.com/microsoft/PyRIT.git      /media/usb/backups/PyRIT.git
git clone --mirror https://github.com/Giskard-AI/giskard-oss.git /media/usb/backups/Giskard.git

# restore one, then check out the commit recorded in data/upstream.json
git clone /media/usb/backups/PyRIT.git PyRIT && git -C PyRIT checkout <pinned-sha>
```

The same output works with any storage: a second disk, a NAS, or an internal
Git mirror. Re-run `node check-upstream.mjs` after updating the catalogue.

## Rebuilding after the data changes

From the repository root:

```bash
node portable/build.mjs
```

That rewrites `portable/dist/hacking-prompt-portable/` from `redteam/`, `blue/`,
`white/`, `gray/`, `black/` and `purple/`. Re-copy the folder into the VM afterwards; the
manifest's checksums change with it.
