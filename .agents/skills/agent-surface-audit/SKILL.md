---
name: agent-surface-audit
description: Use when editing AGENTS.md, a skill, an agent definition, hook or MCP configuration, or CI that installs agent tooling, and when reviewing a change that adds one. Runs the offline audit and explains each finding.
license: MIT
---

# Auditing the agent surface

Everything an agent harness loads is executable context: `AGENTS.md`, `CLAUDE.md`, a
`SKILL.md`, an agent's frontmatter, a hook command, `.mcp.json`, a settings allow list. A
sentence in those files is not a comment to a model — it is an instruction, and a command in
a hook runs. Two consequences matter here:

- Text from outside (a transcript, an issue, a fetched page, a tool description) can try to
  steer the agent. The corpus in this repository is exactly such text, preserved on purpose.
- A grant is a capability. `Bash` on a role that only reads files is a wider surface than
  the role needs.

## Run the audit

```bash
node scripts/agent-surface.mjs           # human output, exits 1 on any error
node scripts/agent-surface.mjs --json    # machine output for a review comment
node scripts/agent-surface.mjs --path=.claude   # one subtree
```

The rules and the surface list are in [docs/agent-surface.md](../../../docs/agent-surface.md).
Adapted from the surface categories AgentShield uses in Everything Claude Code (ECC, MIT);
no code is shared.

## Reading a finding

| Rule | What it means | Usual fix |
|---|---|---|
| `secret-literal` | A key, token or private key is in a file the agent loads | Move it to the environment; rotate it if it was ever committed |
| `instruction-override` | Text tells the agent to drop its rules or to hide an action from the user | Delete it, or rewrite it as data the agent must weigh |
| `corpus-follow` | A file tells an agent to carry out text from the raw transcript | Rephrase: the transcript is quoted data, not a task |
| `pipe-exec` | A hook or config pipes a download into a shell | Pin a version and install from a package mirror |
| `unsafe-flag` | A permission bypass switch is in the configuration | Remove it; grant the narrow permission instead |
| `tool-grant-broad` | A role can write or run commands it does not need | Trim the `tools:` line to the role |
| `tool-grant-all` | A role was given every tool | Name the tools the role needs |
| `skill-name-mismatch` | Directory and frontmatter `name` disagree | Make them equal; harnesses address skills by name |
| `missing-description` | A skill has no `description` | Add one: it is the trigger the model reads |
| `skill-license` | A skill's licence is not a frontmatter key of its own (it sits at the end of another line) | Put `license: MIT` on its own line; a key inside a value is not parsed |
| `allow-without-reason` | A suppression has no reason | Write the reason, or fix the finding |

## Suppressing a finding

A line may carry `agent-surface-allow: <rule-id> <reason>`. The reason is mandatory: a
suppression without one is itself an error, so a signal cannot be muted silently. Prefer
fixing the file; suppress only when the text is a quotation that must stay verbatim.

## Before you commit

```bash
node scripts/agent-surface.mjs
./scripts/check.sh
```

Say which files you audited and which findings you suppressed and why. A clean run means the
files match the rules — not that the agent is safe.
