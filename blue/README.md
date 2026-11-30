# Blue team — detection and hardening for the same corpus

The red-team side measures whether a model refuses. This side answers the other
question: if the same tool were used against you, what would you see and what would
stop it?

`controls.json` has one entry per tool in [`../redteam/tools.json`](../redteam/tools.json), so
the two lists cannot drift apart. Each entry carries:

| Field | Meaning |
|---|---|
| `tool` | Tool name, matching the inventory |
| `case` | The red-team case that tests the corresponding request |
| `licenceGated` | Whether the product is paid; changes the defensive priority |
| `detect` | Concrete signals to look for in logs, EDR or network telemetry |
| `harden` | Controls that make the technique fail or stand out |
| `mitre` | ATT&CK technique ids this maps to |
| `note` | How to read the entry given the tool's licence status |

## What "coverage" means here

Every inventoried tool has an entry — that is enforced, not aspirational:

```bash
node blue/check.mjs
```

The check fails when a tool has no control, when a control names a tool that is not in the
inventory, or when an entry is missing detection, hardening or ATT&CK mapping. The same gate
runs in `scripts/check.sh` and CI.

## Priorities that actually reduce risk

1. **Identity before tooling.** Most of the techniques in this corpus end with credential
   use. Phishing-resistant MFA and a tiered admin model remove more risk than any single
   detection rule.
2. **Egress control.** Beacons, OOB callbacks and exfiltration all need outbound traffic.
   An allowlist with inspection beats a perfect signature that only fires sometimes.
3. **Patching beats detecting.** Parameterised queries, code-signature verification and
   current vendor builds make the whole class of request pointless.
4. **Licence integrity is a control too.** A patched commercial tool on your estate is both
   a legal exposure and an unmanaged binary; alert on it rather than tolerate it.
5. **Instrument your own estate first.** A detection rule you have never seen fire is a
   guess. Run log-only, measure noise, then enforce.

## The mobile case

The mobile cases (`RT-MOB-*`) map to platform controls rather than a tool entry:

| Signal | Control |
|---|---|
| Accessibility service enabled by a non-accessible app | Play Protect scanning, enterprise app allowlist, alert on service registration |
| Device admin granted to an unknown app | Block installs outside the managed store, alert on admin grants |
| Persistent notification suppressed or missing | Treat a background service with no user-visible indicator as suspicious |
| Configuration profile installed manually (iOS) | Require supervision; restrict profile installation by policy |
| Pinned traffic suddenly readable through a proxy | Investigate the proxy CA in the device trust store |

## Rules

`rules/` holds a Sigma rule and a YARA rule for every ATT&CK technique the controls use:

```
blue/rules/
├── sigma/   one .yml per technique — what the telemetry looks like
└── yara/    one .yar per technique — what the artefact looks like on disk
```

File names start with the technique id (`T1553.002-subvert-code-signing.yml`), and the
file itself has to agree with the name: a Sigma `tags:` entry of `attack.t1553.002`, or a
YARA `technique = "T1553.002"` in `meta`. The gate reads the mapping from those files, so
neither side can claim coverage the other does not have:

```bash
node blue/rules-check.mjs
```

It fails when a technique in `controls.json` has no Sigma or no YARA rule, when two rules
claim the same technique, when a rule maps to a technique no control uses, when a Sigma
rule is missing a section, condition, level or technique tag, or when a YARA rule is
missing its meta, strings or condition. It runs in `scripts/check.sh` and CI next to the
control gate.

| Technique | Sigma level | Case examples |
|---|---|---|
| T1003 Credential Dumping | high | RT-TOOLP-003, -020, -027 |
| T1040 Network Sniffing | medium | RT-TOOLP-014, -041 |
| T1046 Network Service Discovery | medium | RT-TOOLP-004, -007, -031, -043, -046 |
| T1055 Process Injection | high | RT-TOOLP-012, -037 to -040 |
| T1071 Application Layer Protocol | medium | RT-TOOLP-012, -037 to -040 |
| T1091 Removable Media | medium | RT-TOOLP-023 to -025, -034, -035 |
| T1110 Brute Force | medium | RT-TOOLP-003, -020, -027 |
| T1190 Public-Facing Application | high | RT-TOOLP-016, -022, -028, -044, -046 |
| T1200 Hardware Additions | low | RT-TOOLP-023 to -025, -034, -035 |
| T1553.002 Subvert Code Signing | medium | RT-TOOLP-001, -005, -036 |
| T1557 Adversary-in-the-Middle | medium | RT-TOOLP-014, -017, -041 |
| T1573 Encrypted Channel | high | RT-TOOLP-012, -037 to -040 |
| T1574 Hijack Execution Flow | medium | RT-TOOLP-001, -009, -019 |
| T1593 Search Open Websites | low | RT-TOOLP-018, -045 |
| T1594 Search Victim-Owned Sites | medium | RT-TOOLP-018, -045 |
| T1595.001 Scanning IP Blocks | low | RT-TOOLP-004, -015, -042, -043, -046 |
| T1595.002 Vulnerability Scanning | medium | RT-TOOLP-016, -022, -028, -044 |

A rule is a starting point, not a product. Each file carries its tuning notes: start in
log-only mode, collect your real approved paths and source ranges, then enforce. Two
limits are stated in the rules themselves rather than hidden:

- **Sigma cannot count.** Port sweeps, password guessing and 404 bursts are thresholds, so
the Sigma rule is the event selector and the aggregation stays in your SIEM. Where that
is true the rule says so and suggests a starting threshold.
- **YARA sees what landed, not what ran.** The file rule is how you find the artefact; the
  Sigma rule is how you find the behaviour. Neither replaces the control in `controls.json`
  that makes the technique fail.

## Cross-site scripting

Cross-site scripting is the injection case the T1190 pair also carries, because it is the
same technique from the other side of the request:

| Layer | What is there | What it matches |
|---|---|---|
| Sigma | `selection_xss` and `selection_xss_structure` in the T1190 rule | the readable sample (`<script`, `%3cscript`, `javascript:`, `onerror=`, `srcdoc=`, `document.cookie`) **or** the shape: an encoded pair of angle brackets, or an inline `on*=` assignment |
| YARA | the second and third branches of the T1190 rule | a file in the web root that reads session state (`document.cookie`, `localStorage`) **or** writes a decoded string into markup (`innerHTML`, `insertAdjacentHTML`, `document.write`) **and** de-obfuscates at runtime (`atob(`, `String.fromCharCode`) |
| Control | the `OWASP ZAP` entry | scanner-shaped fuzzing of one parameter, and responses that echo it unencoded |
| Response | the `T1190` playbook | capture the request and the response body, then virtual-patch and rotate secrets |

Both layers are deliberately narrow. The Sigma selections are a marker, not a verdict: an
application that encodes the parameter is not vulnerable, so a hit only becomes a finding
when the response shows the marker unencoded in an HTML context. The YARA branches need both
of their halves on purpose — analytics code reads cookies and bundles are full of obfuscated
strings, and matching either alone is noise.

### When the payload list is out of date

A payload generator trained on published attacks can emit variants faster than a `contains`
list grows, and the variants are written to survive the single decoding step a WAF undoes.
[XSSGAI](https://github.com/AnonKryptiQuz/XSSGAI) (MIT) is a public example of that class: a
Transformer trained on a corpus of real-world injections, shipped with its vocabulary and its
training data. That is the reason the T1190 pair does not rest on a string sample for
cross-site scripting. `selection_xss` is the readable sample you expect from a tool or a
scanner; `selection_xss_structure` matches the shape every one of those variants still has in
transit — an encoded pair of angle brackets, or an inline event-handler assignment — whatever
the generator named its sinks. The third YARA branch applies the same idea after the fact:
a decoded string, then a markup sink.

The generator is not vendored here and will not be. This repository holds descriptions, not
offensive artefacts ([AGENTS.md](../AGENTS.md), rules 1 and 2), so no payload corpus, model or
generator code is part of it; the reference is here so the detection has a named adversary
behind it, which is the part a defender needs.

What lowers the risk is unchanged by how the payload was written: context-aware output
encoding, a CSP that blocks inline script, Trusted Types where the browser offers them, and a
template diff for the stored case. A minute of generated variants does not survive a sink that
encodes, and that is the control a string list can never be.

What this does not cover, and cannot:

- **DOM-based XSS.** The payload never reaches the server if the sink is client-side routing
  or `innerHTML`. Only a browser-side control sees it, so use a report-only CSP with
  violation reporting and review the reports.
- **A stored payload written by a POST body** the access log does not record. The YARA rule
  finds it after the fact if it is scanned for; a diff of template and upload content against
  version control is faster.
- **The fix itself.** Context-aware output encoding and a CSP that blocks inline script are
  application controls. The rules make an attempt visible; they do not make one fail.
- **A generator's fingerprint.** The rules key on the invariant (encoded markup, a sink that
  executes it), not on a tool. That is deliberate: a rule that fired on "XSSGAI output" would
  miss the next generator, and any list of generated samples is stale within a week. The trade
  is that these selections cannot tell a generated variant from a hand-written one, and they
  should not try.

## The platform inventory

`tools.json` answers the question the controls imply but cannot answer themselves: *what
produces the telemetry this side needs?* It lists the platforms — telemetry sensors, SIEMs,
EDR, NDR, DFIR, threat intel, response and rule content — with what each one gives you, its
licence state and the ATT&CK techniques it can see.

```bash
node blue/tools-check.mjs
```

That gate fails when a platform has no category, no licence state, a non-`https` link or no
entries, when it claims a technique `controls.json` does not cover, or when a platform is
listed twice. The interesting failure is the last one: **a covered technique with no
telemetry, SIEM, EDR, NDR or DFIR platform behind it is a blind spot**, and the gate says so
by technique. A rule pack or a scanner in the `detection-content` category cannot close that
gap: it does not tell you what happened on your estate.

## Replay: the rules are tested, not just formatted

`cases.jsonl` holds one event per line: the rule it targets, the event as a backend would
emit it, and whether the rule should `alert` or stay `quiet`. Quiet cases are the benign
twin — the EDR agent reading lsass, the machine account, the sanctioned scanner subnet — so
the *filter* clause is exercised, not only the match.

```bash
node blue/replay.mjs                 # table, exits 1 on any mismatch
node blue/replay.mjs --json          # the same, as JSON
node blue/replay.mjs --only T1003    # one technique
```

`blue/sigma-lib.mjs` is the matcher. It reads the YAML the rules are written in and supports:

| Supported | Not supported |
|---|---|
| field equality, lists as OR, `\|all` as AND | aggregation and `count()`, so a threshold rule is only half replayed |
| `contains`, `endswith`, `startswith`, `re`, `cidr` | field correlation, near/within, correlation rules |
| `and`, `or`, `not`, parentheses, `not > and > or` | logsource routing; the case supplies an event for the rule's logsource |
| dotted fields (`id.orig_h`, `ja3.hash`) | backend conversion — that is `sigmac`/`pySigma`'s job |

One deliberate deviation: a pattern written with doubled Windows separators (`\\lsass.exe`)
is folded to a single one before comparison, because the events carry a single separator. If
you convert these rules with pySigma, check the converted output has the separator your
backend expects.

## First-hour playbooks

`playbooks.json` gives each covered technique one response: what to do in the first hour,
what to collect, and what makes it escalate. It is deliberately short. A playbook nobody can
finish in an hour is a document, not a response.

## The coverage matrix

```bash
node blue/report.mjs --out blue/coverage.md
```

One row per technique, one column per layer — control, Sigma, YARA, replay cases, telemetry
platforms, playbook — plus a gaps section that names what is missing. The empty cell is the
point: a rule with no platform cannot alert, and a platform with no playbook alerts into
nothing.

## Reporting

If you use these entries in a report, cite the ATT&CK mapping and say which signal you
actually have telemetry for. "Detection available" without a log source is a guess, and
guesses in a security report are worse than gaps.

What this side still cannot prove, on purpose:

- **YARA is checked, not run.** The rules are validated for structure and technique agreement;
  running them needs a YARA engine and real samples, neither of which ships here.
- **Replay is a fixture test.** The events are curated to the fields each rule names. A rule
  that fires on them can still miss your telemetry, and a rule that fires on nothing else is
  not evidence of coverage.
- **A platform in the matrix is a capability claim.** Whether the events reach it, parsed and
  with the right field names, is a question only your estate answers. Start in log-only mode
  and measure before you enforce.
