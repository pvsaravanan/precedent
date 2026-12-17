"""Load live demo scenarios from data/live_scenarios/<id>/ (FR-1)."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from . import config


@dataclass
class Incident:
    id: str
    title: str
    service: str
    started_at: str
    alert_text: str
    error_count: int
    log_path: Path
    answer: dict = field(default_factory=dict)

    def public(self, status: str = "open") -> dict:
        return {"id": self.id, "title": self.title, "service": self.service, "started_at": self.started_at,
                "alert_text": self.alert_text, "error_count": self.error_count, "status": status}


def load_all(root: Path | None = None) -> dict[str, Incident]:
    root = root or config.SCENARIO_DIR
    out: dict[str, Incident] = {}
    for d in sorted(p for p in root.iterdir() if p.is_dir()):
        alert_file = d / "alert.json"
        if not alert_file.exists():
            continue
        a = json.loads(alert_file.read_text())
        answer_file = d / "answer.json"
        out[a["id"]] = Incident(
            id=a["id"], title=a["title"], service=a["service"], started_at=a["started_at"],
            alert_text=a["alert_text"], error_count=a.get("error_count", 0), log_path=d / "logs.jsonl",
            answer=json.loads(answer_file.read_text()) if answer_file.exists() else {},
        )
    return out


def load_seeds() -> list[dict]:
    return json.loads(config.SEED_FILE.read_text())
