"""Check your keys, then reset both Hindsight banks and seed the 10 past incidents.

Same as pressing "Reset demo" in the UI. Run from the repo root:

    python data/scripts/seed_memory.py
"""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app import config  # noqa: E402
from app.incidents import load_seeds  # noqa: E402
from app.memory import memory  # noqa: E402


async def main() -> None:
    print(f"Memory backend: {memory.backend_name} ({config.HINDSIGHT_BASE_URL})")
    print(f"Groq key set: {bool(config.GROQ_API_KEY)}  model: {config.GROQ_MODEL}")
    if memory.backend_name != "hindsight":
        print("HINDSIGHT_API_KEY is not set, so this only seeds the offline stand-in. Add it to .env.")
    seeds = load_seeds()
    print(f"Resetting {config.TEAM_BANK} and {config.BLANK_BANK}, seeding {len(seeds)} incidents...")
    n = await memory.reset_and_seed(seeds)
    print(f"Done: retained {n} items.")
    hits = await memory.recall(config.TEAM_BANK, "login-api 401 invalid_signature kid not found after key rotation")
    print(f"Test recall returned {len(hits)} memories. Top: {hits[0]['text'][:120] if hits else '-'}")


if __name__ == "__main__":
    asyncio.run(main())
