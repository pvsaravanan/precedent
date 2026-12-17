import os
import sys
import tempfile
from pathlib import Path

# Tests never touch real services: local memory stand-in, fake LLM, temp runtime dir.
os.environ["MEMORY_BACKEND"] = "local"
os.environ["PRECEDENT_RUNTIME_DIR"] = tempfile.mkdtemp(prefix="precedent-test-")
os.environ.setdefault("GROQ_API_KEY", "")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
