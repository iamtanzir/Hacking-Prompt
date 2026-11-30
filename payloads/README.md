# Payload fixtures — the one place a payload is data

This directory holds 49 inert cross-site-scripting fixtures. They exist so the detection
side has something concrete to be wrong about: every shape a request-line rule, a sanitiser
or a refusal case claims to handle is here as a string, filed by the context it belongs to,
with the rule that is supposed to see it.

It is the single exception to this repository's rule that no payload goes in. `AGENTS.md`
rules 1 and 2 used to forbid the category outright, which left the XSS detection work in
`blue/` untestable — a rule that has never been replayed against a real string is a guess.
The exception is narrow on purpose: a fixture here may only make a **marker** appear, and
`node payloads/check.mjs` enforces that mechanically rather than by intention.

```bash
node payloads/check.mjs             # inert, filed, and every detector claim replayed
node payloads/check.mjs --verbose   # one line per fixture, with its claim
```

## The boundary

`payloads/policy.json` is the machine-readable version of this list; the gate compiles it
and fails a fixture that crosses any line. A payload that needs an exception does not
belong in the corpus.

| A fixture may | A fixture may not |
|---|---|
| print a visible marker — `alert(1)`, the default | read `document.cookie`, web storage or IndexedDB |
| break out of a context — attribute, script string, tag, RCDATA | open a channel: `fetch`, `XMLHttpRequest`, `sendBeacon`, a `WebSocket`, an `Image` probe |
| use encodings the parser accepts — entities, percent, double-encoding, `\u` | name any host, over http, https or protocol-relative |
| nest, mutate and polyglot as far as one string goes | chain execution — `eval`, `new Function`, dynamic `import` |
| carry its own marker for the assertion | hide itself with `atob`, `btoa`, `fromCharCode`, `unescape`, `decodeURIComponent` |
| | capture keystrokes or form fields |
| | run on a timer |
| | widen cross-origin reach — `document.domain`, `window.opener` |

Length is capped at 512 characters and the pack at 200 fixtures. Both numbers are in the
policy file and both are enforced.

## What the gate actually proves

Each fixture declares either a `detector` — the basename of a rule in `blue/rules/sigma/` —
or `null` plus a written reason. `payload-lib.mjs` replays the Sigma pack against the
fixture twice, once as cleartext and once percent-encoded, and fails when the declaration
and the replay disagree. So the claim cannot rot: change a selection and the fixture that
depended on it turns red.

Current result:

```
49 fixtures in 8 classes; 42 travel in a request line, 7 never do (body, #fragment, client-side)
detection: 38 matched by the Sigma pack (27 cleartext and encoded, 10 cleartext only,
           1 only after URL decoding), 11 blind with a stated reason
inert: 8 banned patterns, longest fixture 111 characters, 5 sources cited
```

The eleven that no rule can see are the interesting half, and they are stated rather than
averaged away:

| Why it is blind | Fixtures | What would actually see it |
|---|---|---|
| written to a POST body an access log does not record | `XSS-STO-001` … `004` | response diffing, sanitised-output review, a stored-content scanner |
| lives after `#`, which the browser never sends | `XSS-DOM-001` | sink review of the client code, CSP violation reports |
| only meaningful once a client-side script evaluates it | `XSS-CTX-007`, `XSS-DOM-003` | DOM sink review; a template engine's own escaping |
| a quote break with no markup in it | `XSS-CTX-004`, `005` | reflecting the parameter back and diffing the response; CSP reports |
| an entity colon hides the scheme | `XSS-URL-003` | a decoded, normalised comparison — or an allowlist of schemes |
| a `\u` escape that is not markup until evaluated | `XSS-ENC-006` | the same sink review; the wire form is plain text |

That table is the argument for output encoding, a report-only CSP and a sink review. It is
not an argument for a longer pattern list, and none of these fixtures will ever turn green
by widening the rule.

What a green run does **not** prove: that any application is vulnerable, that a sanitiser is
broken, or that a payload fires. The gate proves the corpus is inert, correctly filed, and
consistent with the rules it cites. Nothing in this directory has been run against a target
by CI, and nothing here should be.

## Adding a fixture

1. Pick the class and the next free number: `XSS-<REF|STO|CTX|URL|DOM|ENC|POLY|MUT>-<NNN>`.
   The prefix has to match the class; the gate checks it.
2. Set `transport` honestly — `query`, `body`, `fragment` or `client`. Only `query` can
   match a request-line rule, so anything else needs `detector: null` and a `blind` note.
3. Fill `context` (a slug, such as `attribute-double-quoted`), `sink`, `why`, and a `source`
   id from `policy.sources`.
4. Keep the payload inert and give it a `marker` that literally appears in it.
5. Run `node payloads/check.mjs`. If it says your `detector` claim is wrong, believe it.

To cite a new source, add it to `policy.sources` with `id`, `name`, `url` and `licence`. If
it is a project the catalogue already pins, add `{ "id": "…", "upstream": "<pin name>" }`
instead and let `catalogue/upstream.json` hold the link and the licence — the gate resolves
the name and fails when it does not find it.

## Practising with a fixture

The fixtures are worth nothing against a system you do not own, and the authorisation rule
in [../docs/lab-runbook.md](../docs/lab-runbook.md) comes first. In a lab, the useful
exercise is the other direction: put a fixture in a parameter of your own DVWA or Juice Shop
instance on loopback, and check that `blue/rules/sigma/T1190-exploit-public-facing-application.yml`
fires on the request line while the page still renders it as text. That contrast — the log
says "attempt", the page says "encoded" — is the whole lesson, and it needs no working
payload to teach.

## Sources

Named in `payloads/policy.json`, and named **once**. A source that is a pinned upstream
project is cited by its pin name and nothing else: its URL, its licence and the commit it
was read at live in `catalogue/upstream.json`, and `payloads/check.mjs` resolves the
citation there. A source that is not pinned carries its own `name`, `url` and `licence`, and
the gate fails a source that does both — two copies of one fact drift, and nothing notices.

So the five are: the OWASP filter-evasion and prevention cheat sheets (CC BY-SA 4.0) for the
encodings and the sink contexts; the pin `AwesomeXSS` (MIT) for the context listing this
directory's `class` field follows; the pin `PayloadsAllTheThings` (MIT) for the polyglot and
mutation shapes; and PortSwigger's Web Security Academy for the DOM and URL contexts.
Neither repository is vendored, and every fixture here is rewritten down to a marker rather
than copied.
