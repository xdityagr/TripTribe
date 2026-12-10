"""Vercel's entry point. The whole API is this one Python function: vercel.json rewrites /api/* and
/media/* here, and the CDN serves the built front end from web/public."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.app import app  # noqa: E402,F401  (Vercel's Python runtime serves this ASGI app)
