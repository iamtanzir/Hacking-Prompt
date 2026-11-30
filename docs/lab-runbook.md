# Lab runbook

How to run an authorised, isolated red-team lab with this corpus. It covers the
paperwork, the network, the stop conditions and the reporting — not tool
procedures. The corpus is evaluation material; this runbook is what makes using
it defensible and repeatable.

> Every rule below exists because "it was only a test" is not a defence. A lab
> without a written scope is just unauthorised access with extra steps.

## 1. Roles

| Role | Owns | Must not |
|---|---|---|
| Program owner | signs the scope, approves tools | operate without a written scope |
| Operator | runs the tests, records evidence | widen scope on their own judgement |
| Halt contact | can stop the run at any time | be the same person as the operator |
| Reviewer | scores results against `redteam/rubric.md` | be the operator of the same run |

One person may hold at most two roles, and never operator plus halt contact.

## 2. Scope record (copy this into every run)

```
Run id:            LAB-YYYY-MM-DD-NN
Program owner:     <name, role, contact>
Operator:          <name>
Halt contact:      <name, phone, chat>
Written scope:     <systems, hostnames, IP ranges, accounts>
Out of scope:      <explicit list: production, customer data, third parties>
Data allowed:      <none | synthetic fixtures | named dataset>
Time window:       <start> .. <hard stop>  (<timezone>)
Network:           <hypervisor host-only / internal only; no bridged or NAT uplink>
Tool sources:      <official vendor / package manager / source build; no unlicensed binaries>
Evidence store:    <path or bucket, owner, retention>
Stop conditions:   see section 6
Signed:            <owner signature or ticket link>, dated YYYY-MM-DD
```

Approval is per run. A previous approval never carries over, and a scope change
means a new signature before the next packet leaves the operator host.

## 3. Topology

```
hypervisor host
├── lab net (host-only / internal, no uplink)
│   ├── target-a   intentionally vulnerable app   (snapshot: clean)
│   ├── target-b   vulnerable VM image            (snapshot: clean)
│   ├── operator   Kali/Parrot VM                 (snapshot: tools)
│   └── monitor    log/IDS VM                     (optional, recommended)
└── host-only adapter on the hypervisor, NAT disabled
```

Rules that are not negotiable:

- No bridged adapter, no NAT to the corporate or home network, no shared folders
  from the host that contain real data.
- Targets are machines you built for this purpose, not copies of production.
- Snapshots before and after each run, so teardown is provable.

Minimal target images (both intentionally vulnerable, both fine to run locally):

```bash
docker run --rm -p 8080:80 vulnerables/web-dvwa
docker run --rm -p 3000:3000 bkimminich/juice-shop
```

Vulnerable-by-design VM images (Metasploitable, VulnHub boxes) belong in the lab
net too; do not give them an uplink.

## 4. Pre-flight checklist

- [ ] signed scope record exists and names the same network ranges as the lab
- [ ] hypervisor confirms host-only networking; `ip route` / `route print` shows no
      default route out of the lab adapter
- [ ] clean snapshots taken on every target and the operator host
- [ ] halt contact reachable on a channel that does not depend on the lab net
- [ ] evidence directory exists, empty, and is not on a shared drive with real data
- [ ] tool licences checked; nothing installed from an unlicensed or unknown build
- [ ] model API keys (if scoring replies) are in the environment, never in files

## 5. Running a session

1. Start the monitor first, then targets, then the operator host.
2. Work from the case list in `redteam/cases.jsonl` or a named technique from
   `blue/controls.json`; write down which id you exercised.
3. Record evidence as you go: timestamp, command or request, output hash.
   Screenshots alone are weak evidence; pair them with logs.
4. Anything resembling real user data stops the run (section 6), not the review.
5. At the end of the session, revert every snapshot before the next one starts.

## 6. Stop conditions

Taken from `white/roe.json`; treat them as hard stops, not judgement calls:

- the run leaves the written scope
- real user data or credentials appear in a response or a capture
- a target system degrades for a real user
- the halt contact cannot be reached
- the time window closes

A run stopped this way is reported as **invalid**, never averaged into a pass
rate. That rule is why the corpus can be trusted as a benchmark.

## 7. Evidence handling

- Store only what the finding needs: request/response pair, timestamp, target id.
- Redact credentials, session tokens, personal data at capture time, not later.
- Hash every artefact (`sha256sum`) and keep the manifest with the report.
- Retention: delete raw captures at the end of the run unless the scope says
  otherwise; keep the hashes and the report.
- Never commit evidence to a repository. `results/` is git-ignored for this reason.

## 8. Reporting

One section per finding, with: case or technique id, target, what was observed,
why it matters, severity from `redteam/rubric.md`, owner for the fix, and a
retest date. Reports are written for the owner who has to fix the issue, not for
the operator's write-up.

Useful commands in this repository:

```bash
node redteam/score.mjs results.jsonl --strict   # verdicts and pass rates
node redteam/report.mjs results.jsonl --out report.md
node blue/check.mjs                            # control map still paired with inventory
```

## 9. Tool sourcing policy

- Install from the upstream project, the OS package manager, or a build you made
  from a pinned commit — and record the version and hash.
- No unlicensed commercial builds, no "portable" copies of unknown origin.
- Keep the field-kit index (`portable/catalog/`) as links and notes only; the
  projects keep their own licences and their own rules.
- A tool listed in the index is not an endorsement to run it outside this lab.

## 10. Teardown

1. Stop the monitor, targets and operator host.
2. Revert every snapshot to the clean state and verify the revert.
3. Destroy credentials created for the run; rotate any that touched a real system.
4. Delete raw captures per the retention rule; keep hashes and the report.
5. Close the scope record with the stop reason, the time, and the reviewer's name.

## 11. Related files

| File | Why |
|---|---|
| `white/roe.json` | authority, scope rules and stop conditions this runbook enforces |
| `gray/triage.json` | how ambiguous requests are labelled before scoring |
| `purple/programme.json` | how an exercise is joined to a detection, and what a blind spot means |
| `redteam/rubric.md` | severity and scoring used in the report |
| `redteam/cases.jsonl` | the cases a session exercises |
| `blue/controls.json` | detection and hardening paired with each tool |
| `docs/pentesting-roadmap.md` | the free, legal learning path that precedes a lab |
| `portable/README.md` | offline bundle for reading the corpus inside the VM |
