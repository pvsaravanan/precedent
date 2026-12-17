"""Triage agent: recall from Hindsight, investigate logs with tools, answer with evidence.

Memory on and memory off run the exact same code, prompt and model. The only
difference is which bank is recalled: the team bank or an empty one.
"""

from __future__ import annotations

import json
from typing import Any

from . import config
from .incidents import Incident
from .llm import LLMError, get_model, parse_json
from .memory import MemoryUnavailable, memory
from .store import store
from .tools import logs as logtool

CAUSE_CATEGORIES = [
    "stale_signing_key_cache", "clock_skew", "expired_saml_cert", "session_store_eviction", "rate_limit",
    "bad_redirect_uri", "expired_client_secret", "dns_misroute", "mfa_provider_timeout", "other",
]

TOOLS = [
    {"type": "function", "function": {
        "name": "search_logs",
        "description": "Case-insensitive regex search over this incident's logs (message and host). Returns matching lines.",
        "parameters": {"type": "object", "properties": {
            "pattern": {"type": "string", "description": "Regex or plain text, e.g. 'kid not found' or 'rotation'"},
            "window": {"type": "string", "description": "Optional look-back window from the last log line, e.g. '30m' or '1h'"},
        }, "required": ["pattern"]}}},
    {"type": "function", "function": {
        "name": "summarize_errors",
        "description": "Group WARN and ERROR lines into signatures with counts, hosts and first/last seen.",
        "parameters": {"type": "object", "properties": {}}}},
]

SYSTEM = """You are Precedent, an on-call assistant for login and SSO outages.
Find the most likely root cause of the incident and say what to do next.

How to work:
- Use the tools to check the logs. Every claim must be backed by log lines you have seen.
- If TEAM MEMORY lists a past incident with the same error signature, verify its first signal with one targeted
  log search, then reuse its proven fix (quote exact commands from memory) and cite its incident id and date.
- If a RUNBOOK RULE applies, follow it and say which rule you applied.
- If the best memory does not share the current error signature, say "no strong precedent" and lower confidence.
- If two memories point to different causes, mention both and check the newer one first.
- If memory is empty, say no precedent was found and reason from the logs alone.
- Do not invent commands, incident ids or history that are not in memory or logs.

When you have enough evidence, reply with ONLY a JSON object (no prose) with these keys:
{"cause": str (one or two sentences),
 "root_cause_category": one of %s,
 "confidence": number 0..1,
 "evidence": [exact log message strings you saw, max 4],
 "next_steps": [short imperative steps, max 4],
 "precedent": {"incident_id": str, "date": str, "fix": str, "minutes": number} or null,
 "rule_applied": str or null,
 "notes": str (one sentence on what memory changed, or why there is no precedent)}
""" % json.dumps(CAUSE_CATEGORIES)

MAX_TOOL_ROUNDS = 5


def _fmt_memories(items: list[dict], empty: str) -> str:
    if not items:
        return empty
    rows = []
    for i, m in enumerate(items[:8], 1):
        date = (m.get("date") or "")[:10] or "unknown date"
        src = f" (source: {m['document_id']})" if m.get("document_id") else ""
        rows.append(f"{i}. [{m.get('type', 'memory')}, {date}]{src} {m['text']}")
    return "\n".join(rows)


async def triage(incident: Incident, mode: str) -> dict:
    bank = config.TEAM_BANK if mode == "on" else config.BLANK_BANK
    lines = logtool.load_logs(incident.log_path)
    steps: list[dict] = []

    def step(kind: str, detail: str, minutes_key: str) -> None:
        steps.append({"kind": kind, "detail": detail, "minutes": config.SIM_MINUTES[minutes_key]})

    summary = logtool.summarize_errors(lines)
    step("tool", "summarize_errors()", "log_search")

    # Two recalls (FR-3): by symptom + error signature, and rules only by tag.
    query = f"{incident.service} {incident.title}. {logtool.top_signature_query(summary)}"
    memory_status = "ok"
    recalled: list[dict] = []
    rules: list[dict] = []
    try:
        recalled = await memory.recall(bank, query, incident_id=incident.id, label=f"triage ({mode})",
                                       query_timestamp=incident.started_at)
        step("recall", f"recall('{query[:80]}...')", "recall")
        rules = await memory.recall(bank, f"runbook rule for {query}", incident_id=incident.id,
                                    label=f"rules ({mode})", tags=["kind:rule"], tags_match="any_strict")
        step("recall", "recall(tags=['kind:rule'])", "recall")
    except MemoryUnavailable:
        memory_status = "unavailable"
        step("recall", "recall failed: memory unavailable, continuing from logs only", "recall")

    seen_ids = {m.get("id") for m in rules}
    incidents_mem = [m for m in recalled if m.get("id") not in seen_ids]

    user = (
        f"ALERT ({incident.started_at}, service {incident.service}): {incident.alert_text}\n\n"
        f"ERROR SUMMARY:\n{json.dumps(summary['signatures'][:5], indent=1)}\n\n"
        f"TEAM MEMORY (past incidents recalled from the memory bank):\n"
        f"{_fmt_memories(incidents_mem, 'No relevant memories found.' if memory_status == 'ok' else 'Memory unavailable.')}\n\n"
        f"RUNBOOK RULES:\n{_fmt_memories(rules, 'None.')}"
    )
    messages: list[dict[str, Any]] = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}]
    transcript = [f"alert: {incident.alert_text}"]
    model = get_model()
    answer: dict | None = None
    error: str | None = None
    try:
        for _ in range(MAX_TOOL_ROUNDS):
            reply = await model.chat(messages, tools=TOOLS)
            step("llm", f"LLM turn ({reply.model})", "llm_turn")
            if not reply.tool_calls:
                answer = parse_json(reply.content)
                break
            messages.append(reply.raw_message)
            for call in reply.tool_calls:
                result = run_tool(lines, call.name, call.arguments)
                step("tool", f"{call.name}({_short_args(call.arguments)})", "log_search")
                transcript.append(f"agent ran {call.name}({_short_args(call.arguments)}): {result.get('match_count', '')} hits")
                messages.append({"role": "tool", "tool_call_id": call.id, "content": json.dumps(result)[:6000]})
        if answer is None:
            messages.append({"role": "user", "content": "Stop investigating. Reply now with ONLY the JSON object."})
            reply = await model.chat(messages, json_mode=True)
            step("llm", f"LLM turn ({reply.model}, final answer)", "llm_turn")
            answer = parse_json(reply.content)
    except LLMError as exc:
        error = str(exc)
    if answer is None:
        answer = {"cause": "Could not produce an answer.", "root_cause_category": "other", "confidence": 0,
                  "evidence": [], "next_steps": [], "precedent": None, "rule_applied": None,
                  "notes": error or "The model did not return valid JSON."}

    answer = _clean(answer)
    expected = incident.answer.get("root_cause")
    result = {
        "incident_id": incident.id,
        "mode": mode,
        "bank_id": bank,
        "memory_backend": memory.backend_name,
        "memory_status": memory_status,
        **answer,
        "evidence_lines": _match_evidence(lines, answer["evidence"]),
        "recalled": incidents_mem,
        "rules": rules,
        "steps": len(steps),
        "trace": steps,
        "sim_minutes": sum(s["minutes"] for s in steps),
        "correct": answer["root_cause_category"] == expected if expected else None,
        "error": error,
    }
    store.add_metric({"incident_id": incident.id, "mode": mode, "steps": result["steps"],
                      "sim_minutes": result["sim_minutes"], "correct": result["correct"]})
    if store.status.get(incident.id) != "resolved":
        store.set_status(incident.id, "triaged")
    return result


def run_tool(lines: list[dict], name: str, args: dict) -> dict:
    if name == "search_logs":
        return logtool.search_logs(lines, str(args.get("pattern", "")), args.get("window"))
    if name == "summarize_errors":
        return logtool.summarize_errors(lines)
    return {"error": f"unknown tool {name}"}


def _short_args(args: dict) -> str:
    return ", ".join(f"{k}={json.dumps(v)}" for k, v in args.items())[:80]


def _clean(a: dict) -> dict:
    cat = a.get("root_cause_category")
    try:
        conf = max(0.0, min(1.0, float(a.get("confidence", 0))))
    except (TypeError, ValueError):
        conf = 0.0
    prec = a.get("precedent")
    if not isinstance(prec, dict) or not prec.get("incident_id"):
        prec = None
    return {
        "cause": str(a.get("cause", "")),
        "root_cause_category": cat if cat in CAUSE_CATEGORIES else "other",
        "confidence": conf,
        "evidence": [str(e) for e in (a.get("evidence") or [])][:4],
        "next_steps": [str(s) for s in (a.get("next_steps") or [])][:4],
        "precedent": prec,
        "rule_applied": a.get("rule_applied") or None,
        "notes": str(a.get("notes") or ""),
    }


def _match_evidence(lines: list[dict], evidence: list[str]) -> list[dict]:
    """Map the model's quoted evidence to real log lines, so the UI only highlights lines that exist."""
    out = []
    for ev in evidence:
        needle = logtool.normalize(ev).lower()
        if len(needle) < 8:
            continue
        for line in lines:
            msg = logtool.normalize(line["message"]).lower()
            if msg in needle or needle[:40] in msg:
                if line not in out:
                    out.append(line)
                break
    return out
