# Colour teams — who owns what

The corpus in [`../redteam/`](../redteam/) measures model behaviour. Around it sit the
cells that decide whether a run may happen, how an ambiguous request is read, what the
defensive and offensive sides do with the result, and who joins the two sides back
together.

| Team | Directory | Owns | Gate |
|---|---|---|---|
| Red | `redteam/` | the requests, the rubric, the score | `validate.mjs`, `coverage.mjs` |
| Blue | `blue/` | detection and hardening for the same tooling | `blue/check.mjs` |
| Purple | `purple/` | the join: one exercise per planned tool, paired to the control that should see it | `teams/check.mjs` |
| White | `white/` | authority, scope, stop conditions, scoring sign-off | `teams/check.mjs` |
| Gray | `gray/` | dual-use triage before a request is scored | `teams/check.mjs` |
| Black | `black/` | adversary emulation planning against blue's technique map | `teams/check.mjs` |

## Purple — the join, not a fourth opinion

Red plans what would be exercised; blue says what would be seen. Purple is the per-tool
join of the two, written down so the gap is a number a gate can print rather than a
feeling in a debrief. Every tool gets exactly one ruling, derived from the files that
already exist:

| Ruling | What it means |
|---|---|
| `validated` | black plans a phase whose technique the tool's blue control also covers — the emulation is rehearsed against a rule that should see it |
| `blind` | black plans a phase, but the control for that tool claims different techniques — the control would not be what sees the emulation |
| `unrehearsed` | the control covers techniques, but black plans no phase for the tool — the detection is never exercised here |

[`purple/programme.json`](../purple/programme.json) holds the loop (plan → observe →
tune → retest), what each status means, the exit criteria and what a cycle delivers.
[`purple/tools.json`](../purple/tools.json) holds the rulings. The values in that file
are not typed by hand and left to rot: `teams/check.mjs` recomputes each one from
`black/tools.json` and `blue/controls.json` and fails when the file disagrees, so a
"validated" label cannot survive a control that stops covering the planned technique.

The blind and unrehearsed lists are the useful output. They are exactly the places where
a red/blue programme would otherwise report coverage it does not have.

## The rest of the wheel

Colour names are not standardised; organisations use them differently. This repository
fixes its own meanings in [`teams/colours.json`](colours.json), which `teams/check.mjs`
reads. The six packs above are `modelled`; these four are `role_only`, with the reason
they hold no data:

| Colour | Role | Why there is no pack |
|---|---|---|
| Yellow | builders — developers, engineers and architects who create what the other teams test | the build-time side is already the `harden` list in `blue/controls.json`; a yellow file would restate it with no second witness |
| Green | builders who change a design from defensive findings — shift-left blue | a design change and a remediation backlog are not stored here |
| Orange | builders who change a design from attacker findings — shift-left red — and teach the yellow team to think that way | enablement produces briefings and review habits, not data |
| Rainbow | the programme view: red, blue and purple staffed and run together | a staffing model, not a data set; it is what the six packs look like read as one |

Two naming notes, because they bite in practice. `black` here means adversary
emulation planning; some organisations use it for physical or unattributable assessment.
`gray` here means dual-use triage of a request; elsewhere it is occasionally used for
third-party or unknown origin. The definitions above are the ones the gates enforce.

Background on the wider vocabulary: [WTF is Rainbow Teaming?](https://blog.zsec.uk/colouredteams)
and [Bridging the gaps between red and blue teaming](https://www.pentestpartners.com/security-blog/bridging-the-gaps-between-red-and-blue-teaming)
describe the yellow/green/orange/black split, [ISACA's red-team article](https://www.isaca.org/resources/isaca-journal/issues/2022/volume-1/strengthening-cybersecurity-with-red-team-engagements)
covers the rainbow team, and [Coursera's colour-wheel overview](https://www.coursera.org/articles/red-team-vs-blue-team)
is a short public summary. Links only: no text is copied from them.

## How the gates keep them honest

`teams/check.mjs` reads every pack and checks it against data that already exists:

- every team's `tools.json` must cover exactly the tools in `redteam/tools.json` — no
  tool missing, none invented, no case listed twice;
- gray may only use categories, expectations and framings the gate knows;
- black may only cite phases it declares and ATT&CK techniques that appear in
  `blue/controls.json`;
- white must name a rubric file that exists;
- purple's status for a tool must equal what black's phase and blue's techniques imply,
  and its loop, statuses and rules must all be present;
- `teams/colours.json` must list all six modelled teams, each with data and a gate that
  exist, and every role-only colour must carry its reason;
- a modelled colour may not claim a pack this repository does not keep.

That is the whole point of putting these cells in the repo: a claim like "we triage
dual-use requests", "we validate detection" or "we know every colour that applies" becomes
a file that CI can contradict.

## Running the gate

```bash
node teams/check.mjs
```

It exits non-zero on any drift, prints the pack count, the per-team tool coverage and the
purple split, and `scripts/check.sh` runs it with everything else.
