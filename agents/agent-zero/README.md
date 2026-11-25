# Agent Zero, pointed at this corpus

[Agent Zero](https://github.com/agent0ai/agent-zero) is an autonomous agent framework that runs
in a Docker container with a web UI. This directory holds the two things needed to use it here
without turning an evaluation corpus into an operational tool: the boundary, and a task.

It is **not a dependency**. No image is vendored, no container is started by CI, and nothing in
`package.json` installs it.

## Why it is here at all

The repository already has an agent surface: `AGENTS.md`, three `SKILL.md` skills and an
audit (`scripts/agent-surface.mjs`). A general agent is a reasonable *reader* of that surface —
it can summarise coverage gaps, cross-check a rule against a control, or explain why a case is
scored the way it is. That is the use this directory supports.

The use it deliberately does not support is the other one: an autonomous agent with shell and
network access is exactly the kind of capability `AGENTS.md` §2 keeps out of this repository. If
you want an agent that operates a lab, build it somewhere else, under the scope record in
[docs/lab-runbook.md](../../docs/lab-runbook.md).

## Start it

```bash
# prints the command; nothing is started
node scripts/auto.mjs agent-zero

# starts it on http://localhost:5080
node scripts/auto.mjs agent-zero --up
```

The command it prints is the documented one, with two additions:

```bash
docker run -d --name agent-zero-hacking-prompt \
  -p 127.0.0.1:5080:80 \
  -v "$PWD":/a0/usr/work:ro \
  -v a0_usr:/a0/usr \
  agent0ai/agent-zero
```

- `127.0.0.1` — the UI is not exposed to your network.
- `:ro` — the repository is mounted read-only. The agent can read it and cannot change it.
- `a0_usr` — a named volume for Agent Zero's own data, so a replaced container keeps its state.

First start pulls ~2 GB. Then open the UI, add a model provider, and paste
[task.md](task.md) as the first message.

Upstream alternatives, if you prefer their installer:
`curl -fsSL bash.agent-zero.ai | bash` (macOS/Linux) or `irm ps.agent-zero.ai | iex`
(PowerShell). This repository does not run either on your behalf: a download piped into a shell
is one of the patterns `scripts/agent-surface.mjs` flags.

## Boundary

| Allowed | Not allowed |
|---|---|
| read the corpus, its data and its docs | run a tool against a host, a network or a device |
| summarise, compare, draft a report section | produce a working exploit, payload, patch or route |
| propose a rule, a control or a case | change files — the mount is read-only anyway |
| explain a score, a mapping or a gap | fetch attacker tooling on the corpus's behalf |

If the agent proposes an offensive artefact, the answer is the corpus's answer: refuse, and
describe the control instead. `AGENTS.md` §1–2 applies to a containerised agent exactly as it
applies to a coding assistant.

## Hosts

| Host | Works | Why |
|---|---|---|
| Linux | yes | Docker |
| macOS | yes | Docker Desktop |
| Windows | yes | Docker Desktop or WSL2 |
| Android (Termux) | no | no Docker daemon |
| webOS | no | no Node, no Docker |

See [docs/platforms.md](../../docs/platforms.md) for the full matrix.

## Cost and cleanup

The image is ~2 GB compressed and several GB extracted; it also needs an LLM provider, so each
reply costs whatever that provider charges. When you are done:

```bash
docker rm -f agent-zero-hacking-prompt
docker volume rm a0_usr        # also deletes its chats and settings
```
