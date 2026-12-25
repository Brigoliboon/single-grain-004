# Verification

Local checks are the current review gate. No hosted workflow or deployment runs automatically.

## From the complete packet

```sh
set -eu
sample=../upstream/challenges/engineer-004/fixtures/event_sample.jsonl
python3 -B -m unittest discover -s tests -v
python3 -B analyze_events.py "$sample" | cmp - results/report.json
```

Expect ten passing tests on this revision and no output from cmp. If the comparison fails, check the fixture digest, interpreter and changed rules before accepting new evidence.

## Optional simulator checks

Use the sibling fixture and the environment from the [README](../README.md). Node 20+ runs the model tests without a frontend build.

```sh
.venv/bin/python -m pip install -r requirements-test.txt
.venv/bin/python -B -m unittest simulator.test_app
node --test simulator/model.test.mjs
```

## Future automation

For analyzer or test changes, use a pinned interpreter and fixture with an explicit checksum check. For documentation changes, check relative links and placeholders. Require passing checks before merging once a remote exists. Keep submission manual. See [delivery](DEPLOYMENT.md).
