# Real-time analytics · design for review

**Decision** · Keep the existing SDK and put a durable stream ahead of the database. Use PostgreSQL for recent events and precomputed dashboard counts. Keep exports and recovery off the dashboard query path. The first release must prove that the database can process bursts while dashboards stay fresh.

[Engineer 004, brief 2026-07](../REQUIREMENTS.md) supplies the workload and constraints. Only the sample analysis has run. The [capacity and cost model](CAPACITY.md) states what must hold for this plan to work. The [cutover plan](RUNBOOK.md) defines when to stop.

## From browser to dashboard

```mermaid
flowchart TD
  SDK[Existing SDK] --> C[Existing endpoint and compatible collector]
  C -->|Invalid or unresolved| Q[Restricted rejection metadata]
  C -->|Verify tenant and filter fields| K[Kinesis Data Streams]
  K -->|Independent archive reader| S[Encrypted S3 recovery batches]
  K -->|Live reader| W[Normalize and deduplicate]
  W -->|Conflict| Q
  W --> P[(RDS PostgreSQL)]
  P --> A[Minute counts and dashboard API]
  A --> D[Dashboard]
  P --> O[Pending actions]
  O --> T[Personalization worker]
  P --> E[Export worker]
  E --> B[S3 tenant export batches]
  B --> H[Snowflake or BigQuery]
  C -->|Privacy request| V[Verify and track deletion]
  V --> P
  V --> S
  V --> B
  V --> H
```

**Acceptance boundary.** Preserve the SDK's URL, payload aliases, status codes and retry semantics. Test them against captured synthetic requests before routing traffic. Resolve tenant from the existing integration's server-side mapping. A browser-supplied tenant or user ID alone cannot authorize access. Reject unresolved or conflicting scopes. Before logging or appending, parse the envelope and retain only permitted fields per event type. Record the rejection reason and a correlation ID without storing a malformed body. Record privacy requests in a restricted, durable deletion queue in PostgreSQL before accepting them. Do not increment behavioral counters.

Acknowledge an analytics request only after the stream confirms every accepted record. Retry only failed entries when results are known. On an ambiguous timeout reuse the event ID. For an all-or-nothing SDK response a full retry is safe only with stable IDs. If older clients lack IDs, measure that population and document the weaker deduplication guarantee before cutover. Never silently turn a failed append into success.

**Reliability claim.** Target zero missing *acknowledged* events within the recovery window. The producer can send duplicates. For each successful append, record a compact receipt with tenant, event ID, shard and sequence in a restricted audit log. Alert on missing audit writes. Match receipts to archive manifests and then to one processing outcome per unique ID (applied, suppressed or quarantined). The audit write and stream append are separate, so audit gaps require investigation before claiming complete coverage. Separate retry counts from unique events. A browser that closes before delivery, an unverified SDK retry policy or losing both retained copies can still cause loss. A single-region proposal leaves regional disaster recovery open.

## Where each decision lives

| Decision | Reason for the MVP | When to change course |
| --- | --- | --- |
| Provisioned Kinesis over managed Kafka | A fixed shard count can be sized for the stated burst. Two engineers can start with one stream, two readers and no broker sizing. | Reconsider Kafka if existing operations already support it or more independent consumers make the read budget impractical. |
| RDS PostgreSQL over ClickHouse | The team knows PostgreSQL. A transaction can combine unique IDs, counter changes and pending actions. The dashboard needs bounded reads. | If load tests show scans or contention breaking freshness, move analytical projections to a separate column store. Keep the action ledger transactional. |
| PostgreSQL over Redis for rule state initially | An event, its count and the decision to send can commit together. Avoid rebuilding an independently updated cache during a retry. | Add Redis as a disposable read cache only if measured lookup latency warrants it. |
| ECS on Fargate and S3 | Long-running readers can batch work and limit database concurrency. Independent S3 writes preserve a recovery path during a database outage. | Review task utilization, object count and archive lag before adding more workers. |

## A retry, a login and a trigger

Store tenant, event ID, source version, canonical type, anonymous ID, verified identity reference, client time, collector receipt time, allowed properties and the stream position. Partition the stream by tenant plus a distributed visitor key. Track the busiest shard and limit abusive keys before they displace other tenants.

1. **Deduplicate.** Claim the tenant/event pair in a unique key table separate from daily event partitions. Ignore receipt time when comparing normalized content. The same content is a retry. Different content under the same key goes to restricted review. Keep keys across day boundaries for the replay window.
2. **Commit in batches.** In one transaction insert new facts, combine count deltas by tenant, minute, dimension and shard, update eligible visitor state and enqueue newly earned actions. Lock subject state consistently. Advance the reader checkpoint only after commit. Redelivery after a crash hits the same unique keys. The API sums bounded minute buckets by authenticated tenant and exposes the last processed watermark.
3. **Link carefully.** For tenant t-042, evt-0001 is an anonymous pricing view. evt-0003 claims a link to u-5511. Require trusted login evidence before associating the current session's prior views. Close the link at logout or account switch. Keep uncertain history anonymous. Never merge on email alone.
4. **Trigger once.** Assume three distinct eligible pricing views per tenant-local calendar day. Use receipt time for the live rule, store client time separately and exclude uncertain identity links, scanner-like bursts and replays. Use a unique tenant, subject, rule version and day key. A worker sends that key downstream. After an uncertain send to a destination without deduplication, hold for human reconciliation. Suppress expired offers after recovery.

**Exports.** Produce hourly tenant-specific batches from committed events using a checkpoint and a late-arrival overlap. Stage under a deterministic batch ID, merge on tenant/event ID and advance only after destination confirmation. Recheck deletion markers before every retry. Keep a manifest of recipients so a verified deletion reaches both warehouses. See [privacy and restore controls](CONFIG_AND_SECRETS.md).

## What the sample changes

Observed on the [pinned fixture](LOCAL_DEV.md) · 25 lines, 15 involved in findings. SHA-256 `1aeb24b415009e89fcf8acb5a178410faf216dc17b16920d9849ecc8bbb24235`. Line numbers and timing below are observations. Actions are proposed.

| Lines | Event ID | Decision |
| --- | --- | --- |
| 2, 5 | evt-0002 | Count one click. The first receipt took 132 ms by the supplied clocks. The second arrived 7.56 s after event time. That retry cannot establish dashboard delay. |
| 6, 7, 17 | evt-0005, evt-0006, evt-0016 | Client time leads receipt by 47.19 s, 65 minutes and nearly a year. Preserve the discrepancy, use receipt time for live windows and report clock-quality exclusions. |
| 8, 23 | evt-0007, evt-0022 | Remove contact fields before the stream. A later identity claim from the same browser does not authorize contact-based linking. |
| 10 | evt-0009 | Map pageview, timestamp, page_path and ref to the canonical shape. Leave historical receipt unknown. |
| 12 | evt-0011 | Recover tenant only from trusted integration context. Otherwise isolate the record. |
| 13–16 | evt-0012 through evt-0015 | Four paths in 50 ms plus a scanner-like referrer warrant withholding the trigger. Neither signal proves automation. |
| 7, 18 | evt-0006, evt-0017 | The deletion request shares an anonymous ID with the earlier view. Verify request authority and link scope before erasing anything. |
| 20 | evt-0019 | The visitor claims three pricing views. Only one explicit pricing page view for this anonymous ID appears here. The snapshot is incomplete, so do not fire an offer from this claim. |
| 21 | evt-0020 (hint only) | Invalid JSON. Record a parse failure, continue and never trust the apparent ID. |

## What to prove before launch

The riskiest assumption is simultaneous database write and dashboard capacity. Test the [workload and failure cases](CAPACITY.md) before committing to this instance size. The [rollout](RUNBOOK.md) keeps the old system available and gives a human operator control of action ownership. With more time, prioritize regional restore drills and independent analytical storage if measurements justify it.
