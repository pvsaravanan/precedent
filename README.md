# Precedent

**An on-call helper for login and SSO outages that remembers how past incidents were found and fixed.**

When login breaks at 2 AM, the engineer on call is often not the one who fixed the same failure last month. Precedent reads the alert and its logs, recalls similar past incidents from a team memory bank built on [Hindsight](https://github.com/vectorize-io/hindsight) by Vectorize, and answers with the likely cause, the log lines that prove it, and the fix that worked last time. When the incident is resolved, it retains the outcome and uses Hindsight's `reflect` to write a runbook rule it applies to the next alert.

The demo shows the same alert twice, side by side: once against an empty memory bank and once against the team bank.

| Without memory | With Hindsight memory |
|---|---|
| Generic checklist from the logs alone | Names the precedent (for example INC-0412 from Nov 26, fixed in 18 min) |
| No proven fix to reuse | Quotes the exact fix and command that worked |
| Lower confidence | Applies runbook rules written by earlier resolutions |

All incidents, services, hosts, tenants and logs in this repo are made up.

<!-- SCREENSHOT: side-by-side triage of L1 (empty bank vs team bank). Save as docs/img/compare-l1.png and uncomment:
![Same alert, empty bank vs team bank](docs/img/compare-l1.png) -->

### Why the before and after is fair

Memory on and memory off run the same triage code, system prompt, Groq model and log tools. The only argument that changes is which Hindsight bank is recalled: `precedent-auth-oncall` (team history) or `precedent-auth-oncall-blank` (always empty). Any difference in the answer comes from memory.

## Run it locally

Needs Python 3.11+ and Node 20+.

```bash
# 1. Keys: copy the example and fill in HINDSIGHT_API_KEY and GROQ_API_KEY
cp .env.example .env

# 2. Backend (http://127.0.0.1:8000)
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
python data/scripts/seed_memory.py                     # checks keys, creates both banks, seeds 10 past incidents
cd backend && uvicorn app.main:app --reload --port 8000

# 3. Frontend (http://localhost:5173), in a second terminal
cd frontend && npm install && npm run dev
```

The header shows which memory backend is live. Without `HINDSIGHT_API_KEY` the app falls back to a small offline stand-in (labelled "local stand-in") so the UI still works; the real product path is Hindsight.

## Demo flow

1. **Reset demo** (top right) clears both banks and seeds 10 past incidents into the team bank with `retain_batch`.
2. Select **L1 login-api 401 spike**, keep **Compare** on, press **Triage L1**. Left column: empty bank. Right column: the team bank recalls the past stale-key incidents (INC-0412, INC-0423) and goes straight to the signing-key cache. Watch the recalls appear in the memory panel.
3. **Resolve and learn**: confirm the cause and fix. Precedent retains the outcome, then `reflect` writes a structured runbook rule (purple event in the memory panel).
4. Triage **L2 partner-sso**: a different service with the same failure. The rule from L1 is recalled by tag and applied.
5. **L3** (clock skew on one node) recalls a different precedent. **L4** (session evictions) is a weaker match and the agent says so.
6. **Learning curve** tab: simulated minutes to root cause per alert, memory on versus off, and every rule reflect has written.

## How it works

```
React + Vite UI ──► FastAPI ──► agent loop (Groq, tool calling) ──► log tools over synthetic JSONL logs
                         │
                         └──► memory wrapper ──► Hindsight: recall · retain · reflect
```

- `backend/app/agent.py`: triage. Summarise errors, two Hindsight recalls (by symptom and error signature, and rules only by tag), then a Groq tool-calling loop with `search_logs` and `summarize_errors`. Memory on and off run the same code, prompt and model; only the bank differs.
- `backend/app/learn.py`: resolve. Retain the outcome with a stable `document_id`, retain ruled-out guesses, `reflect` with a JSON `response_schema`, retain the rule with `kind:rule`.
- `backend/app/memory.py`: Hindsight wrapper with bank missions, a 10 second recall timeout and the memory-event feed shown in the UI.
- `backend/app/llm.py`: Groq `openai/gpt-oss-120b`, retries malformed tool calls twice, falls back to `qwen/qwen3-32b`, then answers without tools.
- `data/`: 10 seed incidents and 4 live scenarios (`data/scripts/generate_scenarios.py` regenerates the logs deterministically).

See [HINDSIGHT.md](HINDSIGHT.md) for every Hindsight call and why.

**Simulated minutes** are fixed costs per agent step (log search 3, recall 1, LLM turn 2), so the comparison measures how much work the agent needed, not wall-clock time. Each scenario carries a hidden root-cause label so "right cause" is checked automatically.

## Tests

```bash
cd backend && pytest
```

Tests use the offline memory stand-in and a scripted model, so they need no keys. They cover the edge cases: empty and huge log files, memory down during triage, duplicate resolve, bad resolve input, malformed tool calls, and memory on versus off on the same alert.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/incidents`, `/incidents/{id}` | Live scenarios, alert and log preview |
| POST | `/incidents/{id}/triage` `{mode: on\|off}` | Recall and triage |
| POST | `/incidents/{id}/compare` | Both modes in parallel |
| POST | `/incidents/{id}/resolve` | Retain, reflect, retain rule |
| GET | `/memory/timeline`, `/rules`, `/metrics` | Memory feed, learned rules, learning chart |
| POST | `/admin/reset` | Reset both banks and reseed |

## Docs

- [HINDSIGHT.md](HINDSIGHT.md): every retain, recall and reflect call and why
- [docs/article.md](docs/article.md): technical write-up
- [docs/social-posts.md](docs/social-posts.md): LinkedIn and X drafts
- [docs/demo-video-script.md](docs/demo-video-script.md): two minute demo script and shot list

Built with [Hindsight](https://github.com/vectorize-io/hindsight) ([docs](https://hindsight.vectorize.io/)) and Groq.

## License

MIT. See [LICENSE](LICENSE).
