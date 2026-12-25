# Analyzer interface

The analyzer runs offline. The optional [FastAPI companion](../README.md) serves the simulator at `/` and observed findings at `GET /api/sample`. The response includes the checksum, counts, flagged line total and one record per line. Contact values are masked and malformed input is withheld. There are no uploads. Only the pinned fixture is accepted. An unavailable or changed sample returns 503 when using the ASGI app directly.

```sh
python3 -B analyze_events.py /path/to/event_sample.jsonl
```

Pass one binary-readable file with one JSON object per line. The CLI prints a JSON document to standard output. Python callers can use `analyze(raw)` with bytes.

| Output | Meaning |
| --- | --- |
| sha256 | Digest of the original bytes |
| lines | Number of lines from splitlines() |
| flagged_lines | Distinct one-based line numbers referenced by findings |
| counts | Occurrences by rule, omitting rules with no findings |
| findings | Rule name, line numbers, IDs and rule-specific evidence |

A finding can span multiple records. One record can appear under several rules. An unreadable path causes an argument error. Malformed JSON produces a finding and processing continues. A successful exit means the analysis completed, even when findings exist.

The retry comparison ignores received_at. Rapid-view detection groups by tenant and anonymous ID, sorts by event time and clears the window after four eligible views within 100 ms. These are review heuristics. See [sample interpretation](USER_GUIDE.md).
