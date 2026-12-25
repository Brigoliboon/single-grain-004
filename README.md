# Single Grain · Real-Time Analytics Pipeline

Engineer 004 asks how a website personalization service can show fresh data during traffic spikes without losing accepted events. The working artifact is an offline Python analyzer for the synthetic event sample. The AWS system is a design exercise.

**Review status** · The proposed architecture and migration plan are ready for review. The application answer, infrastructure tests and final approval are pending. The VM copy contains documentation only.

## Run the interactive companion

Use Python 3.11+ from the packet directory.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m simulator
```

Open [Pipeline lab](http://127.0.0.1:8764). Select **Run 5 min outage**, then **Restore database** to watch the queue drain. Open **Event inspector** to replay the synthetic sample. Stop the preview with Ctrl+C.

The launcher uses the [sibling fixture](docs/LOCAL_DEV.md) when available. Otherwise it downloads the pinned public sample from GitHub into memory. Both paths verify its checksum. The redesigned companion splits CSS, HTML and ES module JS in `simulator/static`, imports the capacity model from `model.mjs`, loads `/api/sample` asynchronously with a loading/error state and embeds the licensed Inter font and Lucide icons. Traffic, latency and cost are estimates. The Python findings come from the actual fixture.

## Reproduce the evidence

From the complete packet with Python 3.11+ and the sibling upstream checkout, run

```sh
python3 -B -m unittest discover -s tests -v
python3 -B analyze_events.py ../upstream/challenges/engineer-004/fixtures/event_sample.jsonl
```

Observed in the pinned sample — 25 input lines, 15 distinct lines associated with findings. A retry involves two lines. A privacy request can be valid. Neither count measures event loss.

## Where to start

| Question | Read |
| --- | --- |
| What must the answer cover? | [Requirements](REQUIREMENTS.md) · [Milestones](IMPLEMENTATION.md) |
| What changed? | [Changelog](CHANGELOG.md) · [Contributor rules](AGENTS.md) |
| How do I run and interpret it? | [Local setup](docs/LOCAL_DEV.md) · [Reviewer guide](docs/USER_GUIDE.md) · [CLI contract](docs/API_GUIDE.md) |
| How does the sample affect the design? | [Design notes](docs/DESIGN.md) · [Recovery](docs/RUNBOOK.md) |
| Can it handle the load and budget? | [Capacity, test plan and monthly costs](docs/CAPACITY.md) |
| How do we review and package changes? | [Branches](docs/BRANCHING.md) · [Checks](docs/CI_CD.md) · [Delivery](docs/DEPLOYMENT.md) · [Data handling](docs/CONFIG_AND_SECRETS.md) |

Use only synthetic data. Report fields can contain source identifiers and values.
