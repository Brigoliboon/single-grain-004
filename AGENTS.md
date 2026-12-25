# Working on Engineer 004

This repository supports a design interview with an offline evidence tool.

## Scope and layout
Use [requirements](REQUIREMENTS.md) for scope and [milestones](IMPLEMENTATION.md) for order. Ask Boon before expanding scope or resuming paused implementation. Record approved changes in both documents.

- `analyze_events.py` contains the CLI and rules. Keep Python 3.11+ and the standard library.
- `tests/` uses unittest. Keep generated evidence in `results/` and guides in `docs/`.
- Keep the original fixture external and byte-identical. Never repair seeded errors in place.

## Change process
After approval, pick one unchecked item, work from the agreed base and follow [branch rules](docs/BRANCHING.md). Add a test for each changed rule. Run [local checks](docs/CI_CD.md), update checkboxes and log the date in the same change. Distinguish estimates from measurements.

Use only synthetic inputs. Never include keys, live bot files or unreviewed logs. Obtain explicit permission for commits, pushes, merges, deployment, branch deletion and submission.
