import asyncio
import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import agent, config, llm
from app.incidents import load_all
from app.llm import GroqChat, LLMReply, ToolCall
from app.main import app
from app.memory import LocalMemory, MemoryUnavailable, memory
from app.tools import logs as logtool


class FakeModel:
    """Searches the logs once, then answers. Picks a cause only if memory names one."""

    async def chat(self, messages, tools=None, json_mode=False):
        user = messages[1]["content"]
        if tools and not any(m.get("role") == "tool" for m in messages):
            return LLMReply("", [ToolCall("c1", "search_logs", {"pattern": "kid not found|not yet valid|session not found"})],
                            {"role": "assistant", "content": "", "tool_calls": []}, "fake")
        memory_part = user.split("TEAM MEMORY")[1]
        if "stale signing key cache" in memory_part:
            ans = {"cause": "Stale JWKS cache", "root_cause_category": "stale_signing_key_cache", "confidence": 0.9,
                   "evidence": ["token-validator: invalid_signature: kid not found (kid=k-2026-12b)"],
                   "next_steps": ["authctl jwks-cache flush --service login-api"],
                   "precedent": {"incident_id": "INC-0412", "date": "2026-11-26", "fix": "flush", "minutes": 18},
                   "rule_applied": None, "notes": "Matched INC-0412"}
        else:
            ans = {"cause": "Token validation failing", "root_cause_category": "other", "confidence": 0.4,
                   "evidence": [], "next_steps": ["check IdP"], "precedent": None, "rule_applied": None,
                   "notes": "No precedent found"}
        return LLMReply(json.dumps(ans), [], {"role": "assistant", "content": json.dumps(ans)}, "fake")


@pytest.fixture(autouse=True)
def fake_llm():
    llm.set_model(FakeModel())
    yield
    llm.set_model(None)


@pytest.fixture
def client():
    with TestClient(app) as c:
        assert c.post("/admin/reset").json()["seeded"] == 10
        yield c


# --- log tool -------------------------------------------------------------

def test_empty_log_file_gives_clear_message(tmp_path):
    p = tmp_path / "logs.jsonl"
    p.write_text("")
    summary = logtool.summarize_errors(logtool.load_logs(p))
    assert summary["signatures"] == [] and "empty" in summary["note"]


def test_huge_log_file_is_sampled_around_errors(tmp_path):
    p = tmp_path / "logs.jsonl"
    rows = [{"ts": f"2026-12-17T00:00:{i % 60:02d}Z", "level": "INFO", "host": "h", "message": "ok"} for i in range(5000)]
    rows[4000]["level"] = "ERROR"
    p.write_text("\n".join(json.dumps(r) for r in rows))
    lines = logtool.load_logs(p)
    assert len(lines) <= logtool.MAX_LINES and any(l["level"] == "ERROR" for l in lines)


def test_search_logs_and_signatures_on_real_scenario():
    inc = load_all()["L1"]
    lines = logtool.load_logs(inc.log_path)
    hits = logtool.search_logs(lines, "kid not found", "30m")
    assert hits["match_count"] > 0
    top = logtool.summarize_errors(lines)["signatures"][0]
    assert "kid not found" in top["signature"]


def test_bad_regex_falls_back_to_literal():
    assert logtool.search_logs([{"ts": "2026-12-17T00:00:00Z", "message": "a(b", "host": "h"}], "a(b")["match_count"] == 1


# --- memory wrapper ---------------------------------------------------------

def test_duplicate_resolve_updates_same_document():
    m = LocalMemory()
    asyncio.run(m.retain("b", content="first version stale key", document_id="L1"))
    asyncio.run(m.retain("b", content="second version stale key", document_id="L1"))
    assert len(m.banks["b"]) == 1 and "second" in m.banks["b"][0]["text"]


def test_rule_recall_filters_by_tag():
    m = LocalMemory()
    asyncio.run(m.retain("b", content="rule: check jwks cache age", tags=["kind:rule"]))
    asyncio.run(m.retain("b", content="incident jwks cache", tags=["kind:incident"]))
    res = asyncio.run(m.recall("b", "jwks cache", tags=["kind:rule"]))
    assert len(res) == 1 and res[0]["tags"] == ["kind:rule"]


def test_memory_down_triage_still_answers(client, monkeypatch):
    async def boom(*a, **k):
        raise TimeoutError()
    monkeypatch.setattr(memory.backend, "recall", boom)
    r = client.post("/incidents/L1/triage", json={"mode": "on"}).json()
    assert r["memory_status"] == "unavailable" and r["cause"]
    ev = client.get("/memory/timeline").json()[0]
    assert "memory unavailable" in ev["error"]


# --- agent and API ------------------------------------------------------------

def test_memory_on_beats_off_on_same_alert(client):
    r = client.post("/incidents/L1/compare").json()
    assert r["on"]["correct"] is True and r["on"]["precedent"]["incident_id"] == "INC-0412"
    assert r["off"]["recalled"] == [] and r["off"]["precedent"] is None
    assert r["on"]["evidence_lines"], "evidence should map to real log lines"


def test_blank_bank_says_no_precedent(client):
    r = client.post("/incidents/L1/triage", json={"mode": "off"}).json()
    assert r["precedent"] is None and "No precedent" in r["notes"]


def test_resolve_validates_input(client):
    assert client.post("/incidents/L1/resolve", json={"root_cause": "  ", "fix": "x", "minutes": 0}).status_code == 422


def test_resolve_retains_and_writes_rule(client):
    client.post("/incidents/L1/triage", json={"mode": "on"})
    r = client.post("/incidents/L1/resolve", json={"root_cause": "stale signing key cache after rotation",
                                                    "fix": "flushed jwks cache", "minutes": 9,
                                                    "ruled_out": ["IdP outage"]}).json()
    assert r["rule"]["id"] == "L1-rule"
    assert client.get("/rules").json()[0]["source_incident_id"] == "L1"
    ops = [e["op"] for e in client.get("/memory/timeline").json()]
    assert "reflect" in ops and ops.count("retain") >= 3
    assert {i["status"] for i in client.get("/incidents").json() if i["id"] == "L1"} == {"resolved"}


def test_unknown_incident_404(client):
    assert client.post("/incidents/NOPE/triage", json={"mode": "on"}).status_code == 404


# --- LLM retries ----------------------------------------------------------------

def test_malformed_tool_call_is_retried_then_answers(monkeypatch):
    calls = {"n": 0}

    def make(args):
        tc = SimpleNamespace(id="t", function=SimpleNamespace(name="search_logs", arguments=args))
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="", tool_calls=[tc]))])

    async def create(**kw):
        calls["n"] += 1
        return make("{not json" if calls["n"] < 3 else '{"pattern": "kid"}')

    g = GroqChat.__new__(GroqChat)
    g.models = ["m1", "m2"]
    g.client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    reply = asyncio.run(g.chat([{"role": "user", "content": "x"}], tools=agent.TOOLS))
    assert calls["n"] == 3 and reply.tool_calls[0].arguments == {"pattern": "kid"}
