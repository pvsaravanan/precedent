# How Precedent uses Hindsight

Hindsight is Precedent's only long-term memory. Every triage starts with **recall**, every resolution ends with **retain** and **reflect**, and an empty comparison bank shows what memory is worth. All calls use the async Python client (`hindsight-client` 1.3.x) in `backend/app/memory.py`.

## Banks

| Bank | Contents | Used for |
|---|---|---|
| `precedent-auth-oncall` (team) | 10 seed incidents, every resolved alert, ruled-out guesses, runbook rules | Memory-on triage, reflect |
| `precedent-auth-oncall-blank` | Nothing, ever | Memory-off triage in the side-by-side view |

Both are created by `acreate_bank` with a mission, a `retain_mission` (extract service, symptoms, exact error strings, what was tried, root cause, fix with commands, minutes), an `observations_mission` (patterns that repeat across services, contradictions) and a `reflect_mission` (write short, testable runbook rules as a senior SRE). Disposition: skepticism 4, literalism 3, empathy 2.

## Retain

| When | Call | Content | Metadata |
|---|---|---|---|
| Reset / seed | `aretain_batch` | Each past incident as its raw timeline: alert, log excerpts, what responders tried, root cause, fix | `context`, `timestamp` = incident start, `document_id` = incident id, tags `kind:incident`, `service:*`, `cause:*` |
| Resolve | `aretain` | Alert, the agent's triage and evidence, the confirmed cause, fix and minutes | Stable `document_id` = incident id, so resolving twice updates in place |
| Resolve | `aretain` | Each ruled-out hypothesis | tags `kind:ruled-out` |
| After reflect | `aretain` | The runbook rule | `document_id` = `<incident>-rule`, tags `kind:rule`, `service:*` |

We send raw timelines rather than our own summaries so Hindsight does the fact extraction.

## Recall (every triage)

1. `arecall(bank, "<service> <alert title>. <top error signatures>", budget="mid", max_tokens=2048, query_timestamp=<incident start>)` for similar incidents.
2. `arecall(bank, "runbook rule for ...", tags=["kind:rule"], tags_match="any_strict")` so learned rules always reach the prompt even when older incidents outrank them.

Results (text, type, date, source document) go into the LLM prompt and the memory panel. Recall has a 10 second timeout; if Hindsight is down, triage still answers from the logs and the panel shows "memory unavailable".

## Reflect (every resolve)

After the resolve retain returns, `areflect(team_bank, "What runbook rule should on-call follow next time an incident looks like this? ...", budget="mid", response_schema={rule, first_signal_to_check, applies_to_services, confidence})`. Reflect reasons over the whole bank, so a second stale-key incident produces a cross-service rule instead of a one-off note. The structured rule is retained with `kind:rule` and recalled on the next alert.
