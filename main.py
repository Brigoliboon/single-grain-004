"""Expose the simulator at a default Vercel FastAPI entry point."""
from simulator.app import app

__all__ = ["app"]
