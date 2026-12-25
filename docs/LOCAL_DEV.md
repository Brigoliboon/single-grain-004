# Reproduce the local run

Use Python 3.11 or newer. No package installation or AWS account is needed. Run from the complete packet containing analyze_events.py and tests/. The VM documentation copy alone cannot run these checks.

## Input

Use the [pinned synthetic fixture](https://github.com/ericosiu/beat-claude/blob/4b719e4501c8ff98fd3e641c46d3bffe34b9aaa5/challenges/engineer-004/fixtures/event_sample.jsonl). Preserve its bytes, including the malformed line. If the file is elsewhere, change the sample variable.

```sh
python3 --version
sample=../upstream/challenges/engineer-004/fixtures/event_sample.jsonl
sha256sum "$sample"
python3 -B -m unittest discover -s tests -v
python3 -B analyze_events.py "$sample"
```

Expected SHA-256 for this revision

```text
1aeb24b415009e89fcf8acb5a178410faf216dc17b16920d9849ecc8bbb24235
```

If the hash differs, check the source revision and line endings before comparing counts. For a rotated round, preserve the old report and review new findings independently. See [verification](CI_CD.md).
