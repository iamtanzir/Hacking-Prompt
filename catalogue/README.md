# Catalogue — the upstream projects, indexed and pinned

This directory is where the twelve upstream projects meet the corpus. It holds names,
links, categories and pins; it does not hold their text, their commands or their code.

| Project | What this repository takes | What it does not take |
|---|---|---|
| [RedTeam-Tools](https://github.com/A-poc/RedTeam-Tools) | the 121 project names and upstream links, in the 14 categories that repository uses | its descriptions, commands and per-tool write-ups — those stay upstream, under each project's own licence |
| [Viper](https://github.com/FunnyWolf/Viper) | a lab card: what it is and when it belongs in an isolated lab | deployment guides, profiles, payloads; nothing from the repository is bundled |
| [ARTEX](https://github.com/BaaRai/ARTEX) (AGPL-3.0) | a lab card: an autonomous pentest platform, and why it belongs in an isolated lab | its agents, deployment guides and findings workflow; nothing from the repository is bundled |
| [XSStrike](https://github.com/s0md3v/XSStrike) (GPL-3.0) | a lab card: a context-aware XSS scanner, and why it belongs in an isolated lab | its parsers, payload templates and usage manual; nothing from the repository is bundled |
| [Photon](https://github.com/s0md3v/Photon) (GPL-3.0) | a lab card: an OSINT crawler, and why crawling needs written scope | its commands, options and crawl output; nothing from the repository is bundled |
| [Striker](https://github.com/s0md3v/Striker) (GPL-3.0) | a lab card: a reconnaissance and vulnerability scanner, unmaintained since 2019 | its modules, scan output and usage manual; nothing from the repository is bundled |
| [AwesomeXSS](https://github.com/s0md3v/AwesomeXSS) (MIT) | the context taxonomy that `payloads/xss.json` files its fixtures under | its payload list and bypass notes; the fixtures here are rewritten to a marker and gated, not copied |
| [PayloadsAllTheThings](https://github.com/swisskyrepo/PayloadsAllTheThings) (MIT) | the polyglot and mutation shapes, reduced to a marker | the collection itself; it stays upstream under its own licence |
| [Decepticon](https://github.com/BitterSecurity/Decepticon) (Apache-2.0) | a lab card: an autonomous hacking agent that plans an engagement and runs it through specialist sub-agents, and why its unattended design belongs only in an isolated lab | its agents, skills, deployment guides and run traces; nothing from the repository is bundled |
| [hackingtool](https://github.com/Z4nzu/hackingtool) (MIT) | a lab card: the all-in-one category menu whose shape `toolkit.mjs` imitates with links this repository already checks | its installers, its tool catalogue and its AI command layer; nothing from the repository is bundled, and three of its categories (remote-access trojans, phishing kits, denial of service) are things this repository refuses to carry at all |
| [PyRIT](https://github.com/microsoft/PyRIT) (MIT) | the shape the `redteam/pyrit.mjs` adapter exports and imports (`SeedDataset`, pieces, `conversation_id`) | the library itself; install it from PyPI in your own lab |
| [Giskard](https://github.com/Giskard-AI/giskard-oss) (Apache-2.0) | the `case_id` column the `redteam/giskard.mjs` adapter writes and reads | the library itself; install it from PyPI in your own lab |

RedTeam-Tools and Viper carry no standard licence file at the pinned commits. That is
exactly why nothing is copied from them: an index of names and links is a citation, and
copying text without a licence would not be.

## Why the index is mapped to ATT&CK

A list of 121 projects is a reading list, not a control set. Each category is mapped to
the ATT&CK techniques that `blue/controls.json` actually covers, so the index answers a
sharper question: **if this class of tooling were used against me, do I have a detection
and a control for it?**

| Category | Links | Mapped techniques |
|---|---|---|
| Reconnaissance | 22 | T1593, T1594, T1595.001, T1595.002, T1046 |
| Resource Development | 9 | — none covered yet |
| Initial Access | 9 | T1190, T1091, T1200 |
| Execution | 11 | T1055 |
| Persistence | 4 | T1574 |
| Privilege Escalation | 11 | T1574 |
| Defense Evasion | 8 | T1055, T1553.002, T1573, T1574 |
| Credential Access | 11 | T1003, T1040, T1110, T1557 |
| Discovery | 6 | T1046, T1040 |
| Lateral Movement | 8 | T1091, T1557 |
| Collection | 3 | T1040, T1557 |
| Command and Control | 9 | T1071, T1573 |
| Exfiltration | 6 | — none covered yet |
| Impact | 4 | — none covered yet |

The three empty rows are real gaps, not an oversight: no control in `blue/controls.json`
maps to resource development, exfiltration or impact, so the gate prints them as
`no detection mapping yet` on every run instead of letting the total look complete. Closing
one means adding a control (with a case, a rule and a test) — not editing this table.

## The toolkit menu

`catalogue/` is data; `node catalogue/toolkit.mjs` is a reading interface over it, in the shape
an all-in-one toolkit (hackingtool above) presents itself — a numbered category menu — without
the half that installs anything.

```bash
node catalogue/toolkit.mjs                  # 14 categories: links, mapped techniques, gaps
node catalogue/toolkit.mjs recon            # or `1`: every link in one category
node catalogue/toolkit.mjs --search nuclei  # tools by name, or a whole matching category
node catalogue/toolkit.mjs --lab            # the lab cards, their licence and pinned commit
```

Every row is a name and a link out. There is no install step, no command to copy and no
payload, and a category with no ATT&CK mapping prints `no detection mapping yet` instead of
`0/0 mapped`, because those three rows are the finding. `toolkit-lib.mjs` does the selection
and the rendering and has a unit test; `toolkit.mjs` is the thin reader, and both count from
the same files `check.mjs` validates, so the menu cannot disagree with the gate.

## The gate

```bash
node catalogue/check.mjs
```

It fails when:

- a category or a tool has no name, or a tool has no `https://` link — two upstream
  projects are http-only, and their entries say `httpOnly: true` and are counted in the
  output, so a typo cannot quietly downgrade a link;
- two tools share a link, or two categories share a name;
- a category cites a technique id that is malformed, repeated, or **not covered by
  `blue/controls.json`** — the mapping cannot claim cover the blue side does not have;
- a pin that says it backs `payloads/` is not cited by `payloads/policy.json`, or that
  policy cites a project this file does not pin — a pinned project's link, licence and commit
  are written here once, and `payloads/` cites the pin by name so there is no second copy to
  drift;
- a pin is not a full 40-character commit sha, or is missing its licence note, its archive
  link, or its `usedFor` statement;
- `retrieved` is not a date.

The rule is `catalogue-lib.mjs` (unit tested in `test/`), the CLI is `check.mjs`, and both
run in `scripts/check.sh` and CI. The portable bundle copies these three files into its
`data/` snapshot from here, so there is one catalogue, not two.

## Refreshing

The pins are a snapshot, not a live fetch. `portable/check-upstream.mjs` is the only thing
that touches the network, it is optional, and nothing in the corpus depends on it:

```bash
node portable/check-upstream.mjs            # report only
node portable/check-upstream.mjs --strict   # exit 1 if a primary link is gone
```

When a project moves, update `upstream.json` (new commit, new archive link) and rebuild the
bundle with `node portable/build.mjs`. When RedTeam-Tools adds a category, add the category
and decide its mapping: an empty list is honest, a guess is not.

## What this layer deliberately is not

It is not a distribution of those projects, an install script, a deployment guide or a
usage manual. `AGENTS.md` sets that boundary for the whole repository: names, links,
detections and controls, never a working patch, payload, offsets or step-by-step route.
A lab card tells you a project exists and that it belongs in an isolated network; it does
not tell you how to operate it.
