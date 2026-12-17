"""Memory wrapper: every recall, retain and reflect goes through here.

Production path is Hindsight (hindsight-client, async calls). A small in-process
stand-in (`LocalMemory`) exists only so tests and offline UI work run without
network access; the UI labels it clearly when it is in use.
"""

from __future__ import annotations

import asyncio
import logging
import re
from datetime import datetime, timezone
from typing import Any

from . import config
from .store import store

log = logging.getLogger("precedent.memory")

BANK_SETTINGS = dict(
    mission="Help on-call engineers find the root cause of login and SSO incidents fast, using how past incidents were found and fixed.",
    retain_mission=(
        "Extract the affected service, symptoms, exact error strings, what responders tried and whether it worked, "
        "what was ruled out, the root cause, the fix (including exact commands) and minutes to resolve. "
        "Ignore greetings and chatter."
    ),
    observations_mission=(
        "Find failure patterns that repeat across services, and flag when a new incident contradicts an earlier conclusion."
    ),
    reflect_mission=(
        "Answer as a senior SRE writing short, testable runbook rules for login and SSO outages. "
        "Name the first signal to check and the proven fix."
    ),
    disposition_skepticism=4,
    disposition_literalism=3,
    disposition_empathy=2,
)

RULE_SCHEMA = {
    "type": "object",
    "properties": {
        "rule": {"type": "string", "description": "One short, testable runbook rule"},
        "first_signal_to_check": {"type": "string"},
        "applies_to_services": {"type": "array", "items": {"type": "string"}},
        "confidence": {"type": "string", "enum": ["low", "medium", "high"]},
    },
    "required": ["rule", "first_signal_to_check", "applies_to_services", "confidence"],
}


class MemoryUnavailable(Exception):
    pass


def _iso(v: Any) -> str | None:
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return str(v)


class HindsightMemory:
    name = "hindsight"

    def __init__(self) -> None:
        from hindsight_client import Hindsight

        self.client = Hindsight(base_url=config.HINDSIGHT_BASE_URL, api_key=config.HINDSIGHT_API_KEY, timeout=300)

    async def reset_bank(self, bank_id: str) -> None:
        try:
            await self.client.adelete_bank(bank_id)
        except Exception as exc:  # bank may not exist yet
            log.info("delete_bank %s: %s", bank_id, exc)
        await self.client.acreate_bank(bank_id=bank_id, name=bank_id, **BANK_SETTINGS)

    async def retain_batch(self, bank_id: str, items: list[dict]) -> int:
        resp = await self.client.aretain_batch(bank_id=bank_id, items=items)
        return resp.items_count or len(items)

    async def retain(self, bank_id: str, **item: Any) -> None:
        await self.client.aretain(bank_id=bank_id, **item)

    async def recall(self, bank_id: str, query: str, **kw: Any) -> list[dict]:
        resp = await self.client.arecall(bank_id=bank_id, query=query, budget="mid", max_tokens=2048, **kw)
        out = []
        for r in resp.results or []:
            out.append({
                "id": r.id,
                "text": r.text,
                "type": r.type or "world",
                "date": _iso(r.occurred_start or r.mentioned_at),
                "document_id": r.document_id,
                "tags": r.tags or [],
            })
        return out

    async def reflect(self, bank_id: str, query: str, response_schema: dict | None = None) -> dict:
        resp = await self.client.areflect(bank_id=bank_id, query=query, budget="mid", response_schema=response_schema)
        return {"text": resp.text, "structured": resp.structured_output}


class LocalMemory:
    """Offline stand-in with keyword scoring. Not Hindsight; used for tests and when no key is set."""

    name = "local"

    def __init__(self) -> None:
        self.banks: dict[str, list[dict]] = {}

    async def reset_bank(self, bank_id: str) -> None:
        self.banks[bank_id] = []

    async def retain_batch(self, bank_id: str, items: list[dict]) -> int:
        for it in items:
            await self.retain(bank_id, **it)
        return len(items)

    async def retain(self, bank_id: str, content: Any, document_id: str | None = None, tags: list[str] | None = None,
                     timestamp: Any = None, context: str | None = None, metadata: dict | None = None, **_: Any) -> None:
        if isinstance(content, list):
            content = "\n".join(f"{m.get('role', '')}: {m.get('content', '')}" for m in content)
        bank = self.banks.setdefault(bank_id, [])
        bank[:] = [m for m in bank if not (document_id and m["document_id"] == document_id)]
        bank.append({"id": f"{bank_id}-{len(bank)}", "text": content, "type": "experience",
                     "date": _iso(timestamp), "document_id": document_id, "tags": tags or []})

    async def recall(self, bank_id: str, query: str, tags: list[str] | None = None, **_: Any) -> list[dict]:
        q = set(_tokens(query))
        scored = []
        for m in self.banks.get(bank_id, []):
            if tags and not set(tags) & set(m["tags"]):
                continue
            score = len(q & set(_tokens(m["text"])))
            if score:
                scored.append((score, m))
        scored.sort(key=lambda x: -x[0])
        return [dict(m, text=m["text"][:900]) for _, m in scored[:5]]

    async def reflect(self, bank_id: str, query: str, response_schema: dict | None = None) -> dict:
        hits = await self.recall(bank_id, query)
        basis = hits[0]["text"][:200] if hits else "no prior incidents"
        return {"text": f"(local stand-in) Based on: {basis}", "structured": None}


def _tokens(s: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9_]{3,}", s.lower()) if t not in {"the", "and", "for", "with", "from"}]


class Memory:
    """Adds timeouts and the memory-event log (FR-5) on top of a backend."""

    def __init__(self) -> None:
        self.backend = HindsightMemory() if config.MEMORY_BACKEND == "hindsight" else LocalMemory()

    @property
    def backend_name(self) -> str:
        return self.backend.name

    async def recall(self, bank_id: str, query: str, incident_id: str | None = None, label: str = "recall",
                     **kw: Any) -> list[dict]:
        try:
            results = await asyncio.wait_for(self.backend.recall(bank_id, query, **kw), config.RECALL_TIMEOUT_S)
        except Exception as exc:
            store.add_event(incident_id, "recall", bank_id, query, 0, error=f"memory unavailable: {exc.__class__.__name__}",
                            label=label)
            raise MemoryUnavailable(str(exc)) from exc
        store.add_event(incident_id, "recall", bank_id, query, len(results), items=results, label=label)
        return results

    async def retain(self, bank_id: str, incident_id: str | None, label: str, **item: Any) -> None:
        await self.backend.retain(bank_id, **item)
        preview = item["content"] if isinstance(item["content"], str) else "\n".join(
            f"{m['role']}: {m['content']}" for m in item["content"])
        store.add_event(incident_id, "retain", bank_id, preview[:600], 1, label=label, tags=item.get("tags"))

    async def reflect(self, bank_id: str, query: str, incident_id: str | None,
                      response_schema: dict | None = None) -> dict:
        out = await self.backend.reflect(bank_id, query, response_schema=response_schema)
        store.add_event(incident_id, "reflect", bank_id, query, 1, result=out.get("structured") or out.get("text"))
        return out

    async def reset_and_seed(self, seeds: list[dict]) -> int:
        await self.backend.reset_bank(config.TEAM_BANK)
        await self.backend.reset_bank(config.BLANK_BANK)
        items = [seed_to_item(s) for s in seeds]
        count = await self.backend.retain_batch(config.TEAM_BANK, items)
        store.add_event(None, "retain", config.TEAM_BANK, f"Seeded {len(items)} past incidents (retain_batch)", len(items),
                        label="seed")
        return count


def seed_to_item(s: dict) -> dict:
    content = (
        f"Incident {s['id']}: {s['title']}\nService: {s['service']}\nTimeline:\n{s['timeline']}\n"
        f"Root cause: {s['root_cause'].replace('_', ' ')}\nFix: {s['fix']}\nMinutes to resolve: {s['minutes']}"
    )
    return {
        "content": content,
        "context": "resolved auth incident timeline",
        "timestamp": s["started_at"],
        "document_id": s["id"],
        "tags": ["kind:incident", f"service:{s['service']}", f"cause:{s['root_cause']}"],
        "metadata": {"root_cause": s["root_cause"], "minutes": str(s["minutes"])},
    }


memory = Memory()
