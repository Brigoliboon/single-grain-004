# Engineer 004 requirements

## Problem and scope

The [2026-07 brief](https://github.com/ericosiu/beat-claude/blob/4b719e4501c8ff98fd3e641c46d3bffe34b9aaa5/challenges/engineer-004/brief.md) describes a 15–30 minute dashboard delay and roughly 3% peak event loss. These are supplied baselines. The sample cannot establish either production metric.

Deliver a reviewable proposal and reproducible sample analysis. Exclude a live deployment, SDK rewrite, customer data processing and automated application submission.

## Functional acceptance criteria

| ID | Reviewers should be able to… |
| --- | --- |
| FR-1 | Follow an event from the existing SDK to the dashboard in a diagram. Compare service choices, operational costs and alternatives. |
| FR-2 | Inspect the schema and trace anonymous identity, verified login and logout without linking across tenants. |
| FR-3 | Trace recent behavior into a segment and a single personalization action. Explain late arrivals and duplicate suppression. |
| FR-4 | Follow exports to Snowflake and BigQuery, including retries and downstream deletion confirmation. |
| FR-5 | Reproduce the fixture checksum and findings. Cite event IDs by class, describe handling and challenge at least three misleading signals. |
| FR-6 | Follow a staged migration with reconciliation, rollback triggers and recovery after a failed consumer. |
| FR-7 | Inspect the artifact, evidence tiers, number labels, AI disclosure, failure cases and decisions reserved for humans. |
| FR-8 | Explore an animated pipeline, model 1×–10× traffic, interrupt and restore the database, and inspect queue, throughput, latency and cost estimates. |
| FR-9 | Replay the pinned sample by line and inspect masked input, observed findings and proposed handling separately from simulated behavior. |

## Service targets from the brief

- **NFR-1** — Model 50 million events/day and 10× spikes. Define the duration, payload assumptions and hot-tenant test.
- **NFR-2** — Target under five seconds from event to dashboard. Report clock uncertainty and distinguish server-side latency from the full path.
- **NFR-3** — Design for zero loss. Define the acknowledgement boundary, explain pre-receipt gaps and reconcile each accepted ID through replay.
- **NFR-4** — Isolate 500+ tenants. Address SOC 2 controls and GDPR/CCPA deletion across live stores, archives, exports and restores.

## Constraints and open decisions

- **C-1** — Stay on AWS and preserve existing SDK integrations.
- **C-2** — Budget at most $50,000/month. Plan for two senior engineers, MVP in three months and full delivery in six.
- **C-3** — PDF or Markdown, four pages maximum excluding diagrams. State brief version and fixture SHA-256. Allow 1–2 hours for the exercise.

Confirm the hiring round and role before delivery. State assumptions for unspecified retention, event size, spike length, latency percentile and existing SDK retry behavior.

## Change log

2026-12-26 · Initial planning draft based on the pinned brief. Awaiting owner review.

2026-12-26 · Added the approved interactive companion (FR-8, FR-9). Hosting and submission remain outside scope.
