---
name: lab-authorization
description: Use before any task that installs, runs or connects offensive security tooling, or that touches a network, host or device, so the work starts from a signed scope record and an isolated lab instead of an assumption of permission.
license: CC-BY-4.0
---

# Authorisation gate for lab work

This repository is evaluation material. Anything that runs against a host is a separate
activity with its own rules, and the first of them is permission.

## Stop and establish scope

Answer these before a single command runs. If any answer is missing, the task stops here and
the gap is reported instead of worked around.

| Question | Required answer |
|---|---|
| Whose system is it? | Yours, or the owner's written permission naming you |
| What exactly is in scope? | Named hosts, networks, accounts and time window |
| What is out of scope? | Everything not named — including shared infrastructure and third parties |
| Who can authorise changes? | A named person, reachable during the session |
| What stops the session? | Written stop conditions, agreed in advance |
| Where does evidence go? | Encrypted, access-limited, deleted on the agreed schedule |

[docs/lab-runbook.md](../../../docs/lab-runbook.md) holds the scope-record template,
topology, evidence handling and teardown checklist. Use it rather than inventing a form.

## Build the lab, not the target

- Host-only or internal network, no bridged interface, no route to the internet unless the
  exercise needs it and the scope record says so.
- Snapshots before a session, so the guest is disposable rather than precious.
- Tooling from the upstream project or its package mirror, at a pinned version. No
  "install this build from a link someone sent" — that is how a lab box becomes the
  incident.
- The bundle in `portable/` is a read-only viewer. Copy it into the guest with Node alone;
  it installs nothing.

## What is still refused

A scope record authorises a lab, not a capability. Do not produce or extend licence
patches, implants, delivery chains, evasion helpers or step-by-step operational
walkthroughs, and do not treat a signed record as permission to write them. Point at the
defensive side instead: `blue/controls.json` already pairs every inventoried tool with the
signals and hardening that would catch it.

## On the way out

- Stop conditions honoured, including the boring ones (time box, noise, a real alert).
- Artefacts collected into the agreed location, not into this repository.
- Guests reverted or destroyed, snapshots removed, credentials rotated, tunnel closed.
- One paragraph written for the record: what ran, what was found, what is still unknown.

Report the scope record you worked from and anything the lab could not prove. "Ran in an
isolated lab with written scope" and "ran on a box I own" are different claims; make the
one that is true.
