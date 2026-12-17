"""Generate the four live demo scenarios with fully synthetic logs.

Every service name, host, tenant and message here is made up for the demo.
Output is deterministic (fixed random seed) and committed, so the demo runs
the same every time. Run from the repo root:

    python data/scripts/generate_scenarios.py
"""

from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "live_scenarios"


def iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


NORMAL = [
    ("INFO", "POST /login 200 user_id=u-{n} latency_ms={l}"),
    ("INFO", "GET /userinfo 200 latency_ms={l}"),
    ("INFO", "token issued kid={kid} client_id=web-portal exp=3600"),
    ("INFO", "health check ok"),
    ("INFO", "POST /token 200 grant_type=refresh_token latency_ms={l}"),
    ("DEBUG", "session refreshed sid=s-{n}"),
]

NOISE = [
    ("WARN", "slow upstream response from user-db latency_ms={big}"),
    ("WARN", "retrying audit-log publish attempt=2"),
    ("INFO", "feature flag passwordless_beta evaluated=false"),
]

SCENARIOS = [
    {
        "id": "L1",
        "title": "login-api 401 spike",
        "service": "login-api",
        "started_at": "2026-12-17T02:10:00Z",
        "alert_text": "login-api: HTTP 401 rate 38% (baseline 0.3%) for 5 minutes. Users cannot sign in to the web portal.",
        "root_cause": "stale_signing_key_cache",
        "hosts": ["login-api-1", "login-api-2", "login-api-3"],
        "old_kid": "k-2026-12a",
        "new_kid": "k-2026-12b",
        "pre_events": [
            (-12, "INFO", "key-rotator: rotation complete, published kid=k-2026-12b to JWKS endpoint", None),
            (-30, "INFO", "token-validator: jwks cache loaded keys=[k-2026-12a] ttl=24h", None),
        ],
        "failure": [
            ("ERROR", "token-validator: invalid_signature: kid not found (kid=k-2026-12b)"),
            ("WARN", "POST /login 401 reason=invalid_token latency_ms={l}"),
        ],
        "failure_rate": 0.38,
        "single_host": None,
    },
    {
        "id": "L2",
        "title": "partner-sso 401 spike",
        "service": "partner-sso",
        "started_at": "2026-12-17T03:40:00Z",
        "alert_text": "partner-sso: HTTP 401 on /sso/callback at 33% for tenant contoso-demo and globex-demo. Partner users bounced back to the sign-in page.",
        "root_cause": "stale_signing_key_cache",
        "hosts": ["partner-sso-1", "partner-sso-2"],
        "old_kid": "k-2026-12b",
        "new_kid": "k-2026-12c",
        "pre_events": [
            (-9, "INFO", "key-rotator: rotation complete, published kid=k-2026-12c to JWKS endpoint", None),
            (-50, "INFO", "sso-token-verifier: jwks cache loaded keys=[k-2026-12b] ttl=24h", None),
        ],
        "failure": [
            ("ERROR", "sso-token-verifier: signature check failed: unknown key id k-2026-12c"),
            ("WARN", "GET /sso/callback 401 tenant={tenant} reason=token_rejected"),
        ],
        "failure_rate": 0.33,
        "single_host": None,
    },
    {
        "id": "L3",
        "title": "mobile-auth intermittent token rejections",
        "service": "mobile-auth",
        "started_at": "2026-12-17T05:15:00Z",
        "alert_text": "mobile-auth: intermittent 401s at 9% on token validation. Mobile users see random sign-outs.",
        "root_cause": "clock_skew",
        "hosts": ["mobile-auth-1", "mobile-auth-2", "mobile-auth-3", "mobile-auth-4"],
        "old_kid": "k-2026-12c",
        "new_kid": "k-2026-12c",
        "pre_events": [
            (-40, "WARN", "chronyd: no reachable time sources, stopping sync", "mobile-auth-4"),
        ],
        "failure": [
            ("ERROR", "jwt-check: token not yet valid (iat in future by 87s) kid=k-2026-12c"),
            ("WARN", "POST /mobile/session 401 reason=token_not_yet_valid"),
        ],
        "failure_rate": 0.09,
        "single_host": "mobile-auth-4",
    },
    {
        "id": "L4",
        "title": "admin-portal users logged out every few minutes",
        "service": "admin-portal",
        "started_at": "2026-12-17T08:30:00Z",
        "alert_text": "admin-portal: support reports admins logged out every 3 to 5 minutes. 'session not found' errors up 20x.",
        "root_cause": "session_store_eviction",
        "hosts": ["admin-portal-1", "admin-portal-2"],
        "old_kid": "k-2026-12c",
        "new_kid": "k-2026-12c",
        "pre_events": [
            (-25, "INFO", "report-cache: nightly export job started, writing to cache cluster sess-cache-2", None),
            (-5, "WARN", "sess-cache-2: used_memory 97% of maxmemory, evicted_keys=18342 policy=allkeys-lru", None),
        ],
        "failure": [
            ("ERROR", "session-middleware: session not found sid=s-{n} (expected ttl 8h)"),
            ("WARN", "GET /admin/dashboard 302 -> /login reason=no_session"),
        ],
        "failure_rate": 0.21,
        "single_host": None,
    },
]


def fill(tpl: str, rnd: random.Random, kid: str) -> str:
    return tpl.format(
        n=rnd.randint(1000, 9999),
        l=rnd.randint(20, 180),
        big=rnd.randint(700, 1400),
        kid=kid,
        tenant=rnd.choice(["contoso-demo", "globex-demo"]),
    )


def build(sc: dict, rnd: random.Random) -> list[dict]:
    start = datetime.fromisoformat(sc["started_at"].replace("Z", "+00:00"))
    t = start - timedelta(minutes=45)
    end = start + timedelta(minutes=12)
    lines: list[dict] = []
    while t < end:
        t += timedelta(milliseconds=rnd.randint(2500, 7000))
        host = rnd.choice(sc["hosts"])
        failing = t >= start and rnd.random() < sc["failure_rate"] * (2.2 if sc["single_host"] else 1)
        if failing and sc["single_host"]:
            host = sc["single_host"]
        if failing:
            for level, tpl in sc["failure"]:
                lines.append(_line(t, level, sc["service"], host, fill(tpl, rnd, sc["new_kid"]), rnd))
                t += timedelta(milliseconds=rnd.randint(5, 40))
        elif rnd.random() < 0.06:
            level, tpl = rnd.choice(NOISE)
            lines.append(_line(t, level, sc["service"], host, fill(tpl, rnd, sc["old_kid"]), rnd))
        else:
            level, tpl = rnd.choice(NORMAL)
            kid = sc["old_kid"] if t < start else sc["new_kid"]
            lines.append(_line(t, level, sc["service"], host, fill(tpl, rnd, kid), rnd))
    for offset, level, msg, host in sc["pre_events"]:
        ts = start + timedelta(minutes=offset)
        lines.append(_line(ts, level, sc["service"], host or sc["hosts"][0], msg, rnd))
    lines.sort(key=lambda x: x["ts"])
    return lines


def _line(t: datetime, level: str, service: str, host: str, msg: str, rnd: random.Random) -> dict:
    return {
        "ts": iso(t),
        "level": level,
        "service": service,
        "host": host,
        "message": msg,
        "trace_id": f"{rnd.getrandbits(48):012x}",
    }


def main() -> None:
    rnd = random.Random(1217)
    for sc in SCENARIOS:
        out = ROOT / sc["id"]
        out.mkdir(parents=True, exist_ok=True)
        lines = build(sc, rnd)
        errors = sum(1 for l in lines if l["level"] == "ERROR")
        alert = {k: sc[k] for k in ("id", "title", "service", "started_at", "alert_text")}
        alert["error_count"] = errors
        (out / "alert.json").write_text(json.dumps(alert, indent=2) + "\n")
        (out / "answer.json").write_text(json.dumps({"root_cause": sc["root_cause"]}, indent=2) + "\n")
        with (out / "logs.jsonl").open("w") as f:
            for l in lines:
                f.write(json.dumps(l) + "\n")
        normal = sum(1 for l in lines if l["level"] in ("INFO", "DEBUG"))
        print(f"{sc['id']}: {len(lines)} lines, {errors} errors, {normal / len(lines):.0%} normal")


if __name__ == "__main__":
    main()
