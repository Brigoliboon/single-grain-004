# Recovery guide

## Local analysis

| Symptom | Action |
| --- | --- |
| No tests discovered | Run from the packet root with discovery pointed at tests/. Confirm the test file is present. |
| Report differs | Verify the [input hash](LOCAL_DEV.md), then compare rule names and line numbers before changing saved results. |
| Malformed record | Keep the original bytes. Verify that subsequent lines are processed and the hint is treated as untrusted. |
| Missing analyzer on VM | Use the complete local packet. The documentation copy contains no executable code. |

## Migration with the existing SDK

This is a proposed operating plan. The compatibility worker shares the export worker compute allowance during migration. It consumes committed events and holds its own checkpoint. The old dashboard may lag 15–30 minutes according to the brief. Compare closed event windows with the same cutoff. Comparing live totals would misclassify normal delay as missing traffic.

### Responsibilities and scope

| When | Engineer A | Engineer B | Exit condition |
| --- | --- | --- | --- |
| Month 1 | Capture SDK contracts, test the collector and stream | Build the synthetic replay harness, counters and shadow dashboards | Known SDK versions pass compatibility tests and the team can trace one accepted event |
| Month 2 | Add independent archive, retry and recovery drills | Add identity, deletion, tenant isolation and rule evaluation with sends disabled | [Load and fault tests](CAPACITY.md) pass, isolation and deletion verified |
| Month 3 · MVP | Route pilot tenants and rehearse rollback | Validate dashboard counts and enable a single pricing rule for approved tenants | Pilot meets gates with one action sender. Existing exports continue |
| Months 4–6 | Migrate remaining cohorts, validate restore and retire old reads | Deliver Snowflake and BigQuery exports, expand segments and verify deletion receipts | Owners approve parity, budget and final decommission |

Defer ad hoc analytics, broad rule editing and cross-region failover. An unresolved privacy or integrity failure blocks expansion even if the schedule slips.

### Cutover gates

Thresholds below are proposed operating assumptions. The incident lead can stop promotion immediately.

1. **Mirror.** Preserve the SDK endpoint. While legacy owns acknowledgements, mirror sanitized events asynchronously into the new stream. Track mirror failures separately. Send no external actions or customer exports from the new system. Backfill approved history into separate staging tables by tenant and event ID.
2. **Reconcile.** Run in parallel for seven days including a controlled peak. For each tenant, close hourly windows after a 60-minute grace period and rerun after 24 hours. Compare independent ingress receipts, archived records, rejected or suppressed outcomes and applied IDs. Resolve duplicate attempts separately. Require zero unexplained missing accepted IDs, exact counts against canonical replay and no unresolved tenant leaks, duplicate sends or missed deletions. Explain legacy differences by ID, including known legacy loss.
3. **Pilot.** Route one consenting tenant first, then 5%, 25% and 100% of tenants with a traffic cap for each wave. Hold each wave at least 24 hours and through reconciliation. Switch acknowledgement authority to the stream per cohort. Feed the old path from a replayable compatibility worker so it remains current. Verify the fallback watermark before switching reads. Include a busy tenant before general availability.
4. **Transfer effects.** Pause old sends for that tenant, drain pending deliveries, import sent keys, then grant the new sender exclusive ownership with a versioned lease. Reject stale workers at dispatch. Keep a shared delivery history across versions. Transfer export ownership separately after staging parity. Require human approval before retiring the old path.

### Stop and rollback

- Immediately freeze promotion on any unexplained accepted-ID gap, cross-tenant read, duplicate side effect or deletion regression. Isolate affected tenants and disable external sends. A privacy incident also blocks fallback to any affected store.
- If synthetic event-to-render p95 reaches five seconds for two consecutive five-minute windows, or the oldest pending live event exceeds 30 seconds for five minutes, pause exports and nonessential processing. Mark stale dashboards. Return reads to a verified old projection if the new one cannot recover and the owner accepts its slower freshness.
- Keep the durable write path and archive running. Revoke new dispatch ownership, reconcile in-flight keys and resume the old sender only after confirming it is safe. If the old path is stale or cannot suppress duplicates, leave sends off. Revert a broken collector to its last compatible version while preserving the same append contract.
- Save checkpoints and affected IDs, repair, rerun the comparisons and repeat the pilot before promotion. Never delete the stream as part of rollback.

## Recovery drills

| Failure | Response and evidence required |
| --- | --- |
| Stream throttling | Retry failed entries with bounded backoff and stable IDs. If the retry window expires, return the existing retryable failure. Alert on throttling and distinguish unacknowledged attempts. |
| PostgreSQL offline | Let Kinesis buffer while the archive reader continues. Keep checkpoints behind uncommitted work. On recovery replay with action dispatch disabled, measure drain and reconcile each shard. |
| Archive lag | Alarm on missing manifests or a lag above one hour. Escalate if projected recovery approaches seven-day retention. If records expire from both available sources, declare a loss incident. |
| Replay older than the live key window | Rebuild in isolated tables from the archive, apply deletion markers first, deduplicate across the entire rebuild and swap only verified buckets. Never add historical counts to live counts or reissue offers. |
| Warehouse timeout | Check the destination manifest and stable batch ID before retrying. Resume at the last confirmed checkpoint and verify deleted IDs are absent. |
| Ambiguous personalization | Pause that key, check destination receipts and have an operator resolve uncertain sends. Track skipped offers and duplicates separately. |

See [data controls](CONFIG_AND_SECRETS.md) for restore approval. No live infrastructure changes are part of this exercise.
