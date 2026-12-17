"""Settings read from the environment (and a local .env file, never committed)."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env")

DATA_DIR = REPO_ROOT / "data"
SCENARIO_DIR = DATA_DIR / "live_scenarios"
SEED_FILE = DATA_DIR / "seed_incidents.json"
RUNTIME_DIR = Path(os.getenv("PRECEDENT_RUNTIME_DIR", str(DATA_DIR / "runtime")))

HINDSIGHT_BASE_URL = os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.ai")
HINDSIGHT_API_KEY = os.getenv("HINDSIGHT_API_KEY", "")
# "hindsight" (default when a key is set) or "local" (in-process stand-in for offline tests)
MEMORY_BACKEND = os.getenv("MEMORY_BACKEND", "hindsight" if HINDSIGHT_API_KEY else "local")

TEAM_BANK = os.getenv("PRECEDENT_TEAM_BANK", "precedent-auth-oncall")
BLANK_BANK = os.getenv("PRECEDENT_BLANK_BANK", "precedent-auth-oncall-blank")

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
GROQ_FALLBACK_MODEL = os.getenv("GROQ_FALLBACK_MODEL", "qwen/qwen3-32b")

RECALL_TIMEOUT_S = float(os.getenv("RECALL_TIMEOUT_S", "10"))

# Simulated on-call minutes per agent step (FR-8). Fixed costs, not measurements.
SIM_MINUTES = {"log_search": 3, "recall": 1, "llm_turn": 2}

CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
