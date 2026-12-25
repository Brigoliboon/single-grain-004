# Changelog

## Unreleased

### 2026-12-26
- Redesigned the FR-8/FR-9 simulator and event inspector from the approved reference: split static CSS/HTML/JS, shared `model.mjs`, async `/api/sample` loading with loading/error UI, embedded licensed Inter font and Lucide icons, and removed the obsolete inspector module and Chart.js vendor files.
- Revised the design around a durable stream, independent recovery archive and bounded PostgreSQL reads. Added the [capacity and AWS cost model](docs/CAPACITY.md), rollout gates and deletion drills.
- Added scope, milestones, contributor rules and nine guides for reproducing and reviewing the case study.

### 2026-12-25
- Added the local Python analyzer, rule tests and sample evidence. No release has been published.
