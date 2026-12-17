"""Resolve an incident: retain the outcome, reflect a runbook rule, retain the rule (FR-6)."""

from __future__ import annotations

from . import config
from .incidents import Incident
from .memory import RULE_SCHEMA, memory
from .store import now_iso, store


async def resolve(incident: Incident, root_cause: str, fix: str, minutes: int, ruled_out: list[str],
                  last_triage: dict | None) -> dict:
    bank = config.TEAM_BANK
    resolved_at = now_iso()
    agent_part = ""
    if last_triage:
        agent_part = (
            f"Agent triage ({last_triage['mode']} memory, {last_triage['steps']} steps): {last_triage['cause']}\n"
            f"Evidence: {'; '.join(last_triage['evidence'])}\n"
        )
    content = (
        f"Incident {incident.id}: {incident.title}\nService: {incident.service}\n"
        f"Alert: {incident.alert_text}\n{agent_part}"
        f"Engineer confirmed root cause: {root_cause}\nFix applied: {fix}\nMinutes to resolve: {minutes}\n"
        + (f"Ruled out: {'; '.join(ruled_out)}\n" if ruled_out else "")
    )
    tags = ["kind:incident", f"service:{incident.service}"]
    # Stable document_id: resolving twice updates the same memory instead of adding a copy.
    await memory.retain(bank, incident.id, "resolve", content=content, context="resolved auth incident timeline",
                        timestamp=incident.started_at, document_id=incident.id, tags=tags,
                        metadata={"root_cause": root_cause[:200], "minutes": str(minutes)})
    for i, guess in enumerate(ruled_out):
        await memory.retain(bank, incident.id, "ruled-out",
                            content=f"During {incident.id} on {incident.service}, this hypothesis was ruled out: {guess}",
                            context="ruled-out hypothesis during an auth incident", timestamp=incident.started_at,
                            document_id=f"{incident.id}-ruled-out-{i}", tags=["kind:ruled-out", f"service:{incident.service}"])

    # Reflect runs as its own call after retain has returned.
    query = (
        "What runbook rule should on-call follow next time an incident looks like this? "
        f"Service: {incident.service}. Alert: {incident.alert_text} Root cause: {root_cause}. Fix: {fix}. "
        "Generalise across services if past incidents show the same pattern."
    )
    out = await memory.reflect(bank, query, incident.id, response_schema=RULE_SCHEMA)
    structured = out.get("structured") or {}
    rule = {
        "id": f"{incident.id}-rule",
        "text": structured.get("rule") or (out.get("text") or "").strip()[:400],
        "first_signal_to_check": structured.get("first_signal_to_check", ""),
        "applies_to_services": structured.get("applies_to_services") or [incident.service],
        "confidence": structured.get("confidence", ""),
        "source_incident_id": incident.id,
        "created_at": resolved_at,
    }
    rule_content = (
        f"Runbook rule learned from {incident.id} ({incident.service}): {rule['text']} "
        f"First signal to check: {rule['first_signal_to_check']}. "
        f"Applies to: {', '.join(rule['applies_to_services'])}."
    )
    await memory.retain(bank, incident.id, "rule", content=rule_content, context="runbook rule written after an incident",
                        timestamp=resolved_at, document_id=rule["id"],
                        tags=["kind:rule"] + [f"service:{s}" for s in rule["applies_to_services"]])
    store.upsert_rule(rule)
    store.set_status(incident.id, "resolved")
    return {"retained": [incident.id] + [f"{incident.id}-ruled-out-{i}" for i in range(len(ruled_out))] + [rule["id"]],
            "rule": rule}
