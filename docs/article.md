# My on-call agent kept forgetting last month's fix, so I gave it Hindsight

<!-- Title options (pick one, delete the rest):
- My on-call agent kept forgetting last month's fix, so I gave it Hindsight
- I gave an on-call agent Hindsight memory and the 2 AM fix
- Same alert, two agents: what Hindsight memory changed
- How I made an incident agent write its own runbook rules
- Why my SRE agent recalls timelines, not summaries, with Hindsight
-->

At 2:10 AM, login-api starts returning 401 to 38% of requests. The logs say `invalid_signature: kid not found (kid=k-2026-12b)`. Three weeks earlier my team saw exactly this, fixed it in 18 minutes with one command, and wrote it up in a postmortem nobody on call tonight has read.

That gap is what I built Precedent to close. It is an on-call assistant for login and SSO outages that remembers how past incidents were found and fixed, using [Hindsight agent memory](https://github.com/vectorize-io/hindsight) by Vectorize. This post is about the one decision that mattered most: treating memory as the product, not as a retrieval add-on.

> **[SCREENSHOT: the side-by-side view on alert L1. Left column "empty bank", right column "team bank". Capture after running the app locally.]**

## What Precedent does

An alert comes in. Precedent:

1. Summarises the WARN and ERROR lines into signatures with counts and hosts.
2. **Recalls** similar past incidents from a team memory bank in Hindsight, plus any runbook rules the team has learned.
3. Runs a tool-calling loop on Groq (`search_logs`, `summarize_errors`) to check those memories against tonight's logs.
4. Answers with a cause, the log lines that prove it, the next steps, and the precedent it is leaning on: incident id, date, fix, and how long that fix took.

When the engineer confirms the cause and fix, Precedent **retains** the outcome and the hypotheses that were ruled out, then calls **reflect** to write a structured runbook rule. That rule is retained too, and recalled on the next alert.

```
React + Vite UI ──► FastAPI ──► agent loop (Groq, tool calling) ──► log tools
                         │
                         └──► memory wrapper ──► Hindsight: recall · retain · reflect
```

> **[DIAGRAM: architecture image. The ASCII above is enough if you are short on time.]**

## The through-line: run the same agent twice, change only the bank

The thing I wanted to prove was narrow: does memory change what the agent does on the *same* alert? So I made it impossible for anything else to differ.

There are two Hindsight banks. `precedent-auth-oncall` holds the team's history. `precedent-auth-oncall-blank` holds nothing, ever. The triage code, system prompt, model and tools are identical; the only argument that changes is which bank gets recalled.

```python
# backend/app/agent.py
query = f"{incident.service} {incident.title}. {logtool.top_signature_query(summary)}"
recalled = await memory.recall(bank, query, incident_id=incident.id,
                               label=f"triage ({mode})",
                               query_timestamp=incident.started_at)
rules = await memory.recall(bank, f"runbook rule for {query}", incident_id=incident.id,
                            label=f"rules ({mode})",
                            tags=["kind:rule"], tags_match="any_strict")
```

Two recalls, not one. The first finds incidents by symptom and error signature. The second fetches only learned rules by tag. I added the second after noticing that a freshly written rule could be outranked by older, longer incident timelines in a single recall. With a strict tag filter, the rule always reaches the prompt.

`query_timestamp` matters more than it looks. Hindsight is temporally aware, so passing the incident's start time lets "three weeks ago" mean something relative to the alert, not to whenever I happen to replay it.

## What I retain, and why it is the raw timeline

My first instinct was to summarise each past incident into a tidy record and store that. I stopped, because then I am the one deciding which details matter, and I will get it wrong. The detail that cracks the next incident is often a throwaway line: "TTL was still 24h because the earlier change only covered login-api."

So the seed incidents go in as raw timelines with `retain_batch`, and the bank's `retain_mission` tells Hindsight what to extract:

```python
# backend/app/memory.py
BANK_SETTINGS = dict(
    mission="Help on-call engineers find the root cause of login and SSO incidents fast, "
            "using how past incidents were found and fixed.",
    retain_mission=(
        "Extract the affected service, symptoms, exact error strings, what responders tried "
        "and whether it worked, what was ruled out, the root cause, the fix (including exact "
        "commands) and minutes to resolve. Ignore greetings and chatter."
    ),
    reflect_mission=(
        "Answer as a senior SRE writing short, testable runbook rules for login and SSO outages. "
        "Name the first signal to check and the proven fix."
    ),
    disposition_skepticism=4, disposition_literalism=3, disposition_empathy=2,
)
```

Every item gets a stable `document_id` (the incident id) plus tags like `kind:incident`, `service:login-api`, `cause:stale_signing_key_cache`. The stable id is what makes resolving an incident twice update one memory instead of creating a duplicate. I learned that one by watching the bank fill with near-copies during testing.

Ruled-out guesses are retained as their own memories with `kind:ruled-out`. On-call time is lost to checking the IdP status page and the last deploy for the third time. Remembering what was *not* the cause is half the value.

## Reflect turns one fix into a rule

Recall gets you "this happened before." Reflect gets you "here is what to do every time." After a resolve is retained, Precedent asks Hindsight to reason over the whole bank and return a structured rule:

```python
# backend/app/learn.py
query = (
    "What runbook rule should on-call follow next time an incident looks like this? "
    f"Service: {incident.service}. Alert: {incident.alert_text} Root cause: {root_cause}. "
    f"Fix: {fix}. Generalise across services if past incidents show the same pattern."
)
out = await memory.reflect(bank, query, incident.id, response_schema=RULE_SCHEMA)
```

`RULE_SCHEMA` asks for `rule`, `first_signal_to_check`, `applies_to_services` and `confidence`. Because reflect sees every memory, not just the incident in hand, it can notice that login-api (INC-0412) and partner-api (INC-0423) failed the same way after key rotations and write one cross-service rule instead of two one-off notes. The rule is retained with `kind:rule` and per-service tags, and that is what the second recall picks up next time.

## Before and after, on the same alert

Here is alert L1 from the demo data, `login-api 401 spike`, run both ways. (All incidents, hosts and keys in this project are made up.)

<!-- VERIFY: check both paragraphs below against what your local run actually shows, and adjust wording. -->

**Empty bank.** The agent summarises errors and finds `kid not found`, so it can tell something is off with signing keys. But it has nothing to anchor on: its next steps are a generic checklist, it reports no precedent, its confidence is lower, and it has no command it can stand behind.

**Team bank.** Recall returns INC-0412 (login-api, Nov 26, stale JWKS cache after a key rotation, fixed in 18 minutes) and INC-0423 (the same failure on partner-api). The agent runs a targeted log search to confirm the `kid not found` signature, cites INC-0412, and quotes the fix from memory: `authctl jwks-cache flush --service login-api`, then lower the cache TTL from 24h to 10m. The memory also carries what was ruled out last time (IdP outage, bad deploy), so nobody re-checks those.

> **[SCREENSHOT: the two triage cards for L1. Fill in the actual step counts and simulated minutes you see.]**

Then the part I like most. I resolve L1, reflect writes a rule, and I trigger L2: `partner-sso 401 spike`, a different service with a different log string (`signature check failed: unknown key id`). The rule from L1 comes back through the tag-filtered recall, and the agent says which rule it applied.

> **[SCREENSHOT: memory panel showing the purple reflect event and the rule being recalled on L2.]**

To keep the comparison honest I don't time wall-clock latency, which mostly measures Groq and the network. Each agent step has a fixed simulated cost (log search 3 minutes, recall 1, LLM turn 2), and every scenario carries a hidden root-cause label so "right cause" is checked automatically. The Learning curve tab plots that per alert, memory on versus off.

> **[SCREENSHOT: Learning curve tab.]**

Not every alert gets a happy ending, and it shouldn't. L4 (admin-portal session evictions) only weakly matches anything in the bank, and the prompt tells the agent to say "no strong precedent" and lower its confidence rather than force a match. An on-call tool that confidently applies the wrong runbook is worse than one with no memory at all.

## Lessons

**1. Isolate the variable.** Two banks, one code path. Without that I'd only have a feeling that memory helped. With it, the side-by-side view is the argument.

**2. Store what happened, let memory extract it.** Raw timelines plus a precise `retain_mission` beat my hand-written summaries. Hindsight pulled out the commands and the "ruled out" lines I'd have dropped.

**3. Tags are the escape hatch from ranking.** Semantic recall is great for "something like this." For "always include our rules," use tags with a strict match.

**4. Stable document ids or your bank fills with duplicates.** Make every retain idempotent from the start.

**5. Memory is a dependency; plan for it being down.** Recall has a 10 second timeout. If Hindsight doesn't answer, triage continues from the logs alone and the UI says "memory unavailable" instead of failing the page at 2 AM.

The honest limitation: Precedent is only as good as what gets resolved through it. A team that fixes things in Slack and never confirms a resolve will have a thin bank. That is a workflow problem more than a model problem, and it is the next thing I want to work on.

If you want to try this pattern, start with the [Hindsight docs](https://hindsight.vectorize.io/) and this primer on [what agent memory is](https://vectorize.io/what-is-agent-memory). The full code for Precedent, including the seed incidents and both banks, is at [github.com/pvsaravanan/precedent](https://github.com/pvsaravanan/precedent).
