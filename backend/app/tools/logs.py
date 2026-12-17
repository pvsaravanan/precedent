"""Log tool over an incident's synthetic log file (FR-2)."""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

MAX_LINES = 2000

_VOLATILE = [
    (re.compile(r"\b(sid|user_id|trace_id)=[\w-]+"), r"\1=*"),
    (re.compile(r"latency_ms=\d+"), "latency_ms=*"),
    (re.compile(r"by \d+s"), "by Ns"),
    (re.compile(r"evicted_keys=\d+"), "evicted_keys=*"),
    (re.compile(r"tenant=[\w-]+"), "tenant=*"),
]


def load_logs(path: Path) -> list[dict]:
    if not path.exists():
        return []
    lines = []
    with path.open() as f:
        for raw in f:
            raw = raw.strip()
            if not raw:
                continue
            try:
                lines.append(json.loads(raw))
            except json.JSONDecodeError:
                continue
    if len(lines) > MAX_LINES:
        lines = _sample_around_errors(lines)
    return lines


def _sample_around_errors(lines: list[dict]) -> list[dict]:
    """Keep every WARN/ERROR line plus some context, capped at MAX_LINES."""
    keep = set()
    for i, line in enumerate(lines):
        if line.get("level") in ("ERROR", "WARN"):
            keep.update(range(max(0, i - 2), min(len(lines), i + 3)))
    picked = [lines[i] for i in sorted(keep)]
    return picked[-MAX_LINES:]


def normalize(message: str) -> str:
    for pattern, repl in _VOLATILE:
        message = pattern.sub(repl, message)
    return message


def summarize_errors(lines: list[dict], top: int = 6) -> dict:
    """Group WARN/ERROR lines into signatures with counts, hosts and first/last seen."""
    if not lines:
        return {"total_lines": 0, "signatures": [], "note": "Log file is empty: no lines to analyse."}
    groups: dict[str, dict] = {}
    for line in lines:
        if line.get("level") not in ("ERROR", "WARN"):
            continue
        sig = normalize(line.get("message", ""))
        g = groups.setdefault(sig, {"signature": sig, "level": line["level"], "count": 0, "hosts": Counter(),
                                    "first_seen": line["ts"], "last_seen": line["ts"]})
        g["count"] += 1
        g["hosts"][line.get("host", "?")] += 1
        g["last_seen"] = line["ts"]
    ranked = sorted(groups.values(), key=lambda g: (g["level"] != "ERROR", -g["count"]))[:top]
    for g in ranked:
        g["hosts"] = dict(g["hosts"].most_common())
    return {"total_lines": len(lines), "signatures": ranked}


def search_logs(lines: list[dict], pattern: str, window: str | None = None, limit: int = 15) -> dict:
    """Regex (case-insensitive) search; window like '30m' counts back from the last log line."""
    try:
        rx = re.compile(pattern, re.IGNORECASE)
    except re.error:
        rx = re.compile(re.escape(pattern), re.IGNORECASE)
    pool = lines
    if window and lines:
        m = re.fullmatch(r"(\d+)\s*([mh])", window.strip())
        if m:
            span = timedelta(minutes=int(m.group(1)) * (60 if m.group(2) == "h" else 1))
            last = _ts(lines[-1]["ts"])
            pool = [l for l in lines if _ts(l["ts"]) >= last - span]
    hits = [l for l in pool if rx.search(l.get("message", "")) or rx.search(l.get("host", ""))]
    return {"pattern": pattern, "window": window, "match_count": len(hits), "lines": hits[:limit]}


def _ts(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def top_signature_query(summary: dict, n: int = 2) -> str:
    sigs = [s["signature"] for s in summary.get("signatures", []) if s["level"] == "ERROR"][:n]
    return "; ".join(sigs)
