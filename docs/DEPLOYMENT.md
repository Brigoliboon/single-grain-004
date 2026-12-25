# Delivery checklist

This exercise produces a review packet. It requires no public endpoint or AWS provisioning.

1. Confirm the role, current brief and sample digest against the hiring round. The working copy uses brief 2026-07.
2. Reproduce the [checks](CI_CD.md) in a clean copy. Include the runnable analyzer, tests, source reference and reviewed output.
3. Prepare the Markdown or PDF answer within four pages excluding diagrams. Include design choices, failure cases, human approvals, trade-offs and a truthful account of AI assistance and personal verification.
4. Follow the [scoring guide](https://github.com/ericosiu/beat-claude/blob/4b719e4501c8ff98fd3e641c46d3bffe34b9aaa5/SCORING.md). Label numbers observed, estimated, benchmarked or assumed. Link each claim to proof, such as the runnable artifact for tier 2 or source records for tier 3.
5. Open the final package as a reviewer. Check all references without relying on private paths. Keep internal planning notes out of the written answer. Boon approves the final upload.

Before submission, replace a failed candidate with the last verified copy. An external upload has no assumed rollback. No submission has been made.

## Vercel entry point

Keep the project root at `./` and use the FastAPI preset with default build and output settings. Root `main.py` exposes `simulator.app:app`. Without the sibling checkout, the first sample request fetches the pinned public fixture over HTTPS and verifies the digest before caching it per process. Check `/`, `/static/app.mjs` and `/api/sample` after deployment.
