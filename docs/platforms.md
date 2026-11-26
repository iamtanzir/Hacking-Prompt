# Platforms — where the scripts run, and where they do not

Every gate in this repository is a Node script now. `scripts/auto.mjs` is the single entry
point; `scripts/check.sh` is a four-line wrapper around it, kept so CI, `AGENTS.md` and old
notes keep working. That change is the difference between "works on my Linux box" and "works
on a fresh Windows machine without Git Bash".

```bash
node scripts/auto.mjs           # every gate, same set as CI
node scripts/auto.mjs doctor    # what this machine can actually run
```

## The matrix

| Host | Gates | Container lab | Agent Zero | Terminal | Notes |
|---|---|---|---|---|---|
| Linux | yes | yes | yes | bash or sh | Reference platform |
| macOS | yes | yes | yes | zsh or bash | Docker Desktop |
| Windows | yes | yes | yes | PowerShell, cmd or Git Bash | `scripts\auto.cmd` for a double-click; no bash needed |
| Android (Termux) | yes | no | no | sh | `pkg install nodejs`; no Docker daemon |
| webOS | no | no | no | none | No Node runtime; the static bundle opens in its browser |

"Gates: yes" means `check`, `red`, `blue`, `lab --stub` and `report` all work: they are Node
processes reading files and writing to a temporary directory. Nothing needs bash, a compiler,
a package from the network, a model or a key.

## Quick start per host

### Linux and macOS

```bash
npm ci                       # dev-only: TypeScript and @types/node
node scripts/auto.mjs        # or ./scripts/check.sh, which calls the same steps
node scripts/auto.mjs lab --model llama3.2   # needs Ollama, see lab/README.md
```

### Windows

PowerShell, cmd and Git Bash all work; the runner itself is Node, so no shell translation is
involved.

```powershell
npm ci
node scripts\auto.mjs check
scripts\auto.cmd doctor      # same thing from cmd, or double-click
```

`npm run check` is `node scripts/auto.mjs check` on every host, so a CI step and a laptop run
the same list. The one Windows-specific difference is the TypeScript step: the runner calls
`node_modules/typescript/bin/tsc` directly instead of going through `npx`, which is where
`.cmd` shims usually break a script.

### Android (Termux)

```bash
pkg install nodejs git
git clone https://github.com/iamtanzir/Hacking-Prompt
cd Hacking-Prompt
npm ci
node scripts/auto.mjs check
node scripts/auto.mjs lab --stub --limit 5
```

What works: every gate, the scorer on the bundled samples, the adapters round trip and the
whole lab pipeline against the stub model. What does not: a real container lab, because
Termux has no Docker daemon, and therefore Agent Zero. A remote Ollama box still works if the
phone can reach it: `node scripts/auto.mjs lab --model llama3.2 --base-url http://10.0.0.5:11434`
(that flag goes to `lab/pipeline.mjs`).

Android is classified from `TERMUX_VERSION`, because Node on Termux reports `linux`. CI exercises
that path on every host (`node scripts/termux-check.mjs`); what that does and does not prove is
spelled out under [what support means](#what-support-does-and-does-not-mean).

### webOS

There is no Node runtime on a webOS device, so nothing here can execute there. The portable
bundle is the honest answer:

```text
portable/dist/hacking-prompt-portable/index.html    open in the device browser
```

That page and `dashboard.html` are static: they read bundled JSON and render tables. Read-only,
no install, no scripts executed. Do not expect a gate, a lab or an agent on webOS.

## What each command needs

| Command | Needs | Writes |
|---|---|---|
| `check` | Node ≥ 20.11, dev dependencies for the typecheck | a temporary directory, removed after the run |
| `red` | Node only | nothing (dry runs and a temp report) |
| `blue` | Node only | a temporary coverage matrix |
| `lab` (default) | Node only | a temporary directory |
| `lab --model X` | a reachable Ollama with model `X` | `--out`, default `results/lab` |
| `report` | Node only | `--out`, or stdout |
| `doctor` | Node only | nothing |
| `agent-zero` | Docker, plus outbound network the first time | a Docker volume and a container |

## Agent Zero

`node scripts/auto.mjs agent-zero` prints the container command, with this repository mounted
**read-only** at `/a0/usr/work` and the UI bound to loopback. `--up` runs it. The image is
`agent0ai/agent-zero`, ~2 GB, and it is not bundled or vendored here.

Why not "just install it": Agent Zero is an autonomous agent with shell and network tools. In a
repository whose rules forbid operational capability (`AGENTS.md` §2), the only defensible use
is analysis of the corpus — reading files, summarising gaps — with the repo mounted read-only
and no host access. `agents/agent-zero/task.md` is that task. Read
[agents/agent-zero/README.md](../agents/agent-zero/README.md) before starting it.

Container reality by host: Linux, macOS and Windows (Docker Desktop or WSL2) can run it. Termux
and webOS cannot. That is a Docker limitation, not a flag this repository can add.

## What "support" does and does not mean

- It means the **offline** workflow runs on that host with Node alone.
- CI now proves three of the rows with one command: `validate` runs
  `node scripts/auto.mjs check` on `ubuntu-latest`, `validate-windows` runs it on
  `windows-latest` under PowerShell with no bash, and `validate-macos` runs it on
  `macos-latest` with zsh and the BSD userland. A gate that breaks on a path separator, a
  `.cmd` shim, GNU-only tooling or a case-insensitive import fails the job for that host.
- Android/Termux has a simulated CI check, not a Termux host: `node scripts/termux-check.mjs`
  (a step of `check`, so it runs on all three CI hosts) sets `TERMUX_VERSION=0.118.1` and then
  asserts against the real commands: `doctor` classifies the host as Android with `gates: yes`,
  `docker: no`, `agentZero: no` and the Termux shell; `agent-zero` exits non-zero with "Docker
  is not available on Android (Termux)" instead of probing for a daemon; and `blue`, `red`,
  `lab --stub` and `report` each run to exit 0 while the environment still says Android.
  What that proves: the classification path, the capability gating and the four offline commands
  the platform table promises, executed on the same Node code every host runs. What it does not
  prove: Termux itself. There is no Android kernel, bionic libc, ARM CPU, `pkg install nodejs` or
  phone filesystem involved, `TERMUX_VERSION` is the only Termux signal the code reads, and
  nothing measures speed, memory or battery on a device. A real Termux failure still has to be
  reproduced on the device, starting with `node scripts/auto.mjs doctor`.
- macOS and Windows specifics that could still surprise you: path separators in the JSON data
  (no native paths are stored), line endings in `.cmd`/`.sh` files, and antivirus latency on a
  large `node --test` run.
