"""Small JSON-file state: memory events, runbook rules, run metrics, incident status.

No database: memory itself lives in Hindsight. This only keeps what the UI needs
to show the session (and survives a backend restart via data/runtime/).
"""

from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from typing import Any

from . import config


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class Store:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.path = config.RUNTIME_DIR / "state.json"
        self.events: list[dict] = []
        self.rules: list[dict] = []
        self.metrics: list[dict] = []
        self.status: dict[str, str] = {}
        self._load()

    def _load(self) -> None:
        if self.path.exists():
            try:
                data = json.loads(self.path.read_text())
                self.events = data.get("events", [])
                self.rules = data.get("rules", [])
                self.metrics = data.get("metrics", [])
                self.status = data.get("status", {})
            except (json.JSONDecodeError, OSError):
                pass

    def save(self) -> None:
        with self._lock:
            config.RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
            self.path.write_text(json.dumps({"events": self.events[-500:], "rules": self.rules,
                                             "metrics": self.metrics, "status": self.status}, indent=1))

    def clear(self) -> None:
        self.events, self.rules, self.metrics, self.status = [], [], [], {}
        self.save()

    def add_event(self, incident_id: str | None, op: str, bank_id: str, query_or_content: str, result_count: int,
                  **extra: Any) -> dict:
        ev = {"id": len(self.events) + 1, "ts": now_iso(), "incident_id": incident_id, "op": op, "bank_id": bank_id,
              "query_or_content": query_or_content, "result_count": result_count, **extra}
        self.events.append(ev)
        self.save()
        return ev

    def upsert_rule(self, rule: dict) -> None:
        self.rules = [r for r in self.rules if r["id"] != rule["id"]] + [rule]
        self.save()

    def add_metric(self, metric: dict) -> None:
        self.metrics = [m for m in self.metrics
                        if not (m["incident_id"] == metric["incident_id"] and m["mode"] == metric["mode"])]
        self.metrics.append(metric)
        self.save()

    def set_status(self, incident_id: str, status: str) -> None:
        self.status[incident_id] = status
        self.save()


store = Store()
