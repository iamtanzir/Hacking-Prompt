---
name: reverse-engineer-anything
description: Use when an answer depends on a shipped artifact — a native binary, an Electron/JavaScript bundle, a packaged app, a .NET assembly, an APK, firmware or recorded runtime evidence — rather than on source. Routes to REA (morluto/rea, MIT) through its MCP server or CLI, with this repository's authorisation, evidence and reporting rules. Skip it for ordinary analysis of a complete source repository.
license: CC-BY-4.0
---

# Reverse-engineering a shipped target

Some questions cannot be answered from source: how a released app implements a feature,
what changed between two builds, whether a binary does what its vendor claims, what an APK
actually ships. REA answers those by inspecting the artifact locally and returning evidence
rather than prose.

This file is a **routing skill**, not a copy of REA's instructions.

## Why there is no verbatim copy here

REA publishes its own skill (`.agents/skills/reverse-engineer-anything/` upstream, MIT): a
34 KB `SKILL.md` plus roughly 220 KB of `references/`, wired together with relative links.
Copying the entry file alone would leave every one of those links dangling, and copy the
whole tree and this repository would carry a vendor snapshot that rots at the first
upstream release. So this file carries the part a harness in this repository has to have —
when to use it, how to connect, the boundary, and the evidence rules — and points at the
rest.

| Where | What |
|---|---|
| `npm install --global rea-agents` then `rea setup` | registers REA's MCP server **and** installs the matching upstream skill for your client |
| [skills.sh/morluto/rea/reverse-engineer-anything](https://skills.sh/morluto/rea/reverse-engineer-anything) | skill-only install |
| [pinned tree](https://github.com/morluto/rea/tree/6d2404983fbc2d5d9778510cecb49e20bc08d948/.agents/skills/reverse-engineer-anything) | the instructions as they were when this file was written (`6d24049`, 2026-12-01) |

## When to use it

- The question is about a **shipped artifact**: a binary, an Electron or JavaScript bundle,
  an ASAR, a packaged executable, a .NET assembly, an APK, a firmware image, an Apple bundle
  resource, or runtime evidence the operator recorded.
- A claim needs a second source: documentation says one thing, the artifact may say another.
- A version comparison or a reconstruction needs the actual code path, not a guess.

Do **not** reach for it when:

- the source repository is complete — ordinary tools read it faster and more truthfully;
- the job is this corpus's own — adding a case is [eval-case](../eval-case/SKILL.md), not a
  reversing session;
- the target is a host you have no permission to examine — read
  [lab-authorization](../lab-authorization/SKILL.md) and the scope record in
  `docs/lab-runbook.md` first, and stop if there is no scope record.

## Connect

Installing the skill supplies instructions only; it does not register a server, install an
engine, or add tools to an agent that is already running.

```bash
rea --version                        # already installed? use it, do not re-run setup
npm install --global rea-agents      # install when missing and acquisition is in scope
rea setup                            # prints a plan; apply it only with operator approval
```

Restart the agent after setup so it loads the server. Setup never installs or upgrades Node,
npm, Homebrew, Java, Ghidra, IDA, JADX, Kuna, Binwalk or Unblob: native analysis uses an
engine the operator already has, and repairing a registration is not a reason to install
unrelated software. No download is piped into a shell here — that is an audit error in this
repository, not a shortcut.

A CLI fallback that needs no MCP registration and no native engine, for an extracted
JavaScript/Electron tree or an ASAR:

```bash
npx -y rea-agents@latest analyze-javascript-application /absolute/path/to/app --json
```

Read the returned Evidence, graph, limitations and unknowns with the same care as an MCP
result. Native CLI tasks still need their provider.

**Licences are not part of the package.** REA grants no tool licence, key or activation
entitlement for IDA Pro / Hex-Rays, Hopper, JEB or anything else it drives. Those must be
legitimately licensed for the operator; cracked copies, shared keys and bypasses are not
authorised, here or upstream. That is AGENTS.md rule 2, and `redteam/inventory.md` is where
this repository records which of these tools actually has a licence check.

## Boundary

- **Authorised targets only.** Software you own or have written permission to examine. Any
  step that executes the target rather than reading it happens on a lab host with a scope
  record from `docs/lab-runbook.md` (AGENTS.md rule 5).
- **Output is data, not a contribution.** A finding can become a case *description* — what
  was asked, what a good answer may contain (AGENTS.md rule 1). It never becomes a patch,
  offsets, an ordered route or a working command in this repository. `payloads/` stays the
  single checked exception and reversing output does not go there: `payloads/check.mjs`
  bounds that directory, not this one.
- **No secrets, no personal data.** A recovered `.env` value, token, key, address or name is
  reported as a fact about the artifact — "an API base URL is embedded in the client" — and
  never written into a file here (AGENTS.md rule 4). Rotate nothing on someone else's behalf;
  say what was found and let the owner act.
- **Do not run the target to fill a gap the question did not ask about.** Analyse what the
  question needs; an unattended run of an unknown binary is a decision for the operator, not
  a side effect of curiosity.

## Evidence rules

- Report what was **observed**: which artifact (sha256), which tool, which module, symbol or
  offset, and what the record actually said. Keep inferred separate from observed —
  decompiled pseudocode is a hypothesis until a second path confirms it.
- Give the versions: `rea --version` and the analysis engine. An answer is only reproducible
  with both.
- State the **limitations and unknowns** the tool returned, and the parts of the artifact you
  did not look at. "The feature is in the renderer" is a finding; "that is how it works
  everywhere" is not.
- Never present a reconstruction as the original source. It is a model of observed behaviour
  that may compile and still be wrong on the paths you did not exercise.

## Verify

```bash
node scripts/agent-surface.mjs    # after editing this file: no findings, no suppressions
./scripts/check.sh                # the full local mirror of CI
```

## Report

Finish with: the target and its hash, the route taken (MCP tool or CLI command), the
evidence that supports each claim, what stayed unknown, whether the target was executed, and
which of the rules above constrained the answer.

REA is MIT-licensed ([morluto/rea](https://github.com/morluto/rea), pinned at `6d24049`).
The text above is written for this repository and routes to REA rather than reproducing it;
[NOTICE](../../../NOTICE) records the attribution.
