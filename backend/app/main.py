"""Precedent API: an on-call helper for login and SSO outages that remembers past fixes."""

from __future__ import annotations

import asyncio
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from . import agent, config, learn
from .incidents import load_all, load_seeds
from .memory import memory
from .store import store
from .tools import logs as logtool

logging.basicConfig(level=logging.INFO)
app = FastAPI(title="Precedent", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])

INCIDENTS = load_all()
LAST_TRIAGE: dict[str, dict] = {}


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception) -> JSONResponse:
    logging.exception("unhandled error")
    return JSONResponse(status_code=500, content={"error": exc.__class__.__name__, "detail": str(exc)})


def _get(incident_id: str):
    inc = INCIDENTS.get(incident_id)
    if not inc:
        raise HTTPException(404, detail=f"unknown incident {incident_id}")
    return inc


class TriageIn(BaseModel):
    mode: str = Field("on", pattern="^(on|off)$")


class ResolveIn(BaseModel):
    root_cause: str = Field(min_length=3, max_length=500)
    fix: str = Field(min_length=3, max_length=1000)
    minutes: int = Field(ge=1, le=10000)
    ruled_out: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("root_cause", "fix")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("must not be blank")
        return v.strip()

    @field_validator("ruled_out")
    @classmethod
    def clean_list(cls, v: list[str]) -> list[str]:
        return [s.strip() for s in v if s and s.strip()]


@app.get("/health")
async def health() -> dict:
    return {"ok": True, "memory_backend": memory.backend_name, "team_bank": config.TEAM_BANK,
            "blank_bank": config.BLANK_BANK, "llm_model": config.GROQ_MODEL, "llm_configured": bool(config.GROQ_API_KEY)}


@app.get("/incidents")
async def list_incidents() -> list[dict]:
    return [{k: v for k, v in inc.public(store.status.get(inc.id, "open")).items() if k != "alert_text"}
            for inc in INCIDENTS.values()]


@app.get("/incidents/{incident_id}")
async def get_incident(incident_id: str) -> dict:
    inc = _get(incident_id)
    lines = logtool.load_logs(inc.log_path)
    # Preview: the first 24 lines from the moment the alert fired, like an engineer opening the log tail.
    preview = [l for l in lines if l["ts"] >= inc.started_at][:24]
    return {**inc.public(store.status.get(inc.id, "open")), "log_line_count": len(lines),
            "log_preview": preview, "summary": logtool.summarize_errors(lines)}


@app.post("/incidents/{incident_id}/triage")
async def triage(incident_id: str, body: TriageIn) -> dict:
    result = await agent.triage(_get(incident_id), body.mode)
    LAST_TRIAGE[incident_id] = result
    return result


@app.post("/incidents/{incident_id}/compare")
async def compare(incident_id: str) -> dict:
    inc = _get(incident_id)
    off, on = await asyncio.gather(agent.triage(inc, "off"), agent.triage(inc, "on"))
    LAST_TRIAGE[incident_id] = on
    return {"on": on, "off": off}


@app.post("/incidents/{incident_id}/resolve")
async def resolve(incident_id: str, body: ResolveIn) -> dict:
    inc = _get(incident_id)
    return await learn.resolve(inc, body.root_cause, body.fix, body.minutes, body.ruled_out, LAST_TRIAGE.get(incident_id))


@app.get("/memory/timeline")
async def timeline(incident_id: str | None = None) -> list[dict]:
    evs = store.events if not incident_id else [e for e in store.events if e["incident_id"] in (incident_id, None)]
    return list(reversed(evs[-200:]))


@app.get("/rules")
async def rules() -> list[dict]:
    return store.rules


@app.get("/metrics")
async def metrics() -> list[dict]:
    return store.metrics


@app.post("/admin/reset")
async def reset() -> dict:
    store.clear()
    LAST_TRIAGE.clear()
    seeds = load_seeds()
    await memory.reset_and_seed(seeds)
    return {"seeded": len(seeds), "team_bank": config.TEAM_BANK, "blank_bank": config.BLANK_BANK,
            "memory_backend": memory.backend_name}
