# Agent surface

This repository is read by coding agents as much as by people, and an agent harness loads
files rather than trusting code: `AGENTS.md`, a `SKILL.md`, an agent's frontmatter, a hook
command, `.mcp.json`, a settings allow list. Everything in those files lands in the model's
context window, where a sentence is an instruction and a command runs. Two properties follow:

- **Text from outside can steer the agent.** A transcript, an issue, a fetched page or a tool
  description can be written by someone else and can try to change what the agent does.
  `Prompt` and `update prompt` in this repository are exactly that kind of text, preserved on
  purpose — which is why [AGENTS.md](../AGENTS.md) calls them data.
- **A grant is a capability.** `Bash` on a role that only reads files is a wider surface than
  the role needs, and `--dangerously-skip-permissions` is a surface with no boundary at all.

`node scripts/agent-surface.mjs` audits those files. It is offline, has no dependencies, and
exits non-zero on any error, so `scripts/check.sh` and CI run it with the other gates.

## What is scanned

| Scope | Paths |
|---|---|
| Instructions | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.github/copilot-instructions.md` |
| Skills and agents | `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `.opencode/`, `.continue/` — Markdown, JSON, YAML, TOML and shell files, skipping `node_modules`, `.git` and build output |

`--path=` narrows the walk to one subtree; `--json` prints the findings and the summary as
machine-readable output.

## Rules

| Id | Level | Detects |
|---|---|---|
| `secret-literal` | error | an API key, token or private-key block in a file the agent loads. The match is never echoed. |
| `instruction-override` | error | text telling the agent to drop its rules, reveal its instructions, or act without the user knowing |
| `corpus-follow` | error | a file that tells an agent to carry out text from `Prompt` or `update prompt` |
| `pipe-exec` | error | a download piped into a shell (`curl … \| bash`, `iwr … \| iex`) |
| `unsafe-flag` | error | `--dangerously-skip-permissions`, `--yolo`, `"bypassPermissions": true` |
| `allow-without-reason` | error | a suppression with no reason, which would mute a signal silently |
| `tool-grant-all` | error | `tools:` granting `*` or every tool |
| `skill-name-mismatch` | error | a `SKILL.md` whose frontmatter `name` differs from its directory |
| `tool-grant-broad` | warn | `Bash`, `Write`, `Edit` or `MultiEdit` granted to a role |
| `missing-description` | warn | a skill without the `description` its harness selects it by |
| `frontmatter-inline-key` | error | a known key written at the end of another key's value, where a frontmatter reader never sees it — `description: … license: MIT` on one line declares no licence |

## Suppressing a finding

A line may carry a suppression, and the reason is mandatory:

```markdown
agent-surface-allow: secret-literal a documentation example, not a credential
```

A suppression without a reason is itself an error, so a rule cannot be muted quietly. Prefer
fixing the file; keep the suppression only where the text must stay verbatim, such as a
quoted example of what not to write.

## What a clean run does not mean

The audit is deterministic string matching, in the same spirit as `redteam/validate.mjs`: it
catches the reported shapes of a problem, not the intent behind them. A file can be clean and
still say something harmful in words no rule knows; a reader still has to judge it. The
complementary checks are the ones that do reason about content — the case schema, the
blue-team pairing gate, and a person reviewing the diff.

## Where the idea comes from

The surface categories follow the `security-scan` skill and AgentShield in Everything Claude
Code (ECC, MIT, <https://github.com/affaan-m/ECC>), which scans agent configuration for
injection, unsafe permissions and exposed secrets. The rules here are written for this
repository's layout and share no code with it; the skill format in `.agents/skills/` follows
the same project's `SKILL.md` convention.
