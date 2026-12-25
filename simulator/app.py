"""Serve a local read-only inspector. Only the pinned synthetic sample is accepted."""
import hashlib
import json
from functools import lru_cache
from pathlib import Path
from urllib.request import urlopen

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from analyze_events import CONTACT, analyze

STATIC = Path(__file__).resolve().parent / "static"
FIXTURE = Path("challenges/engineer-004/fixtures/event_sample.jsonl")
SAMPLE = STATIC.parents[2] / "upstream" / FIXTURE
REVISION = "4b719e4501c8ff98fd3e641c46d3bffe34b9aaa5"
SAMPLE_URL = f"https://raw.githubusercontent.com/ericosiu/beat-claude/{REVISION}/{FIXTURE.as_posix()}"
DIGEST = "1aeb24b415009e89fcf8acb5a178410faf216dc17b16920d9849ecc8bbb24235"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


def masked(value):
    if isinstance(value, list):
        return [masked(item) for item in value]
    if isinstance(value, dict):
        return {key: "[masked]" if CONTACT.search(key) else masked(item)
                for key, item in value.items()}
    return value


def inspect_sample(raw):
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Unexpected sample checksum")
    report = analyze(raw)
    events = []
    for number, line in enumerate(raw.splitlines(), start=1):
        matches = [f for f in report["findings"] if number in f["lines"]]
        invalid = any(f["rule"] == "malformed" for f in matches)
        events.append({"line": number, "payload": None if invalid else masked(json.loads(line)),
                       "findings": matches})
    return {"events": events, "sha256": report["sha256"], "counts": report["counts"],
            "lines": report["lines"], "flagged": report["flagged_lines"]}


@lru_cache(maxsize=1)
def load_sample():
    try:
        raw = SAMPLE.read_bytes()
    except FileNotFoundError:
        # Serverless deployments have no sibling checkout. Cache only verified data.
        with urlopen(SAMPLE_URL, timeout=10) as response:
            raw = response.read(65536)
    return inspect_sample(raw)


@app.get("/api/sample")
def sample():
    try:
        return load_sample()
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Pinned sample missing or changed. See local setup.") from exc


@app.get("/")
def home():
    return FileResponse(STATIC / "index.html")
