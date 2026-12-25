# Capacity, freshness and cost

**Decision gate** · Test a single Multi-AZ PostgreSQL writer before adding another database. The [design](DESIGN.md) depends on bounded dashboard queries and batched writes. All workload, latency and spending figures below are estimates or proposed targets. No benchmark has run.

## Workload assumptions and estimates

The [brief](../REQUIREMENTS.md) supplies 50 million events per day, 10× spikes, 500+ tenants, a sub-five-second dashboard and a $50,000 monthly ceiling. Assume a 30-day month, 1,000 bytes per sanitized record including key, a single record per event and one 15-minute spike each day above baseline. This deliberately adds the spike to the daily volume.

| Estimate | Calculation | Result |
| --- | --- | --- |
| Mean and peak | 50,000,000 ÷ 86,400, then multiply by 10 | 579 and 5,787 events/s |
| Peak input | 5,787 × 1,000 bytes/s | 5.79 MB/s |
| Events per day including spike | 50,000,000 × (1 + 9 × 900 ÷ 86,400) | 54,687,500 |
| Monthly stream input | 54,687,500 × 30 | 1,640,625,000 writes, about 1,528 GiB |
| Recent database data | 8 days × 54,687,500 × assumed 2,500 bytes incl. indexes and key records ÷ 2³⁰ | 1,019 GiB before extra headroom |
| Backlog after 5 minutes offline at peak | 300 × 5,787 | 1.74 million records |
| Drain while peak persists | 1,736,100 ÷ (8,000 − 5,787) | About 785 s if the writer sustains 8,000 events/s |

**Stream sizing.** [AWS shard limits](https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html) give 1,000 records/s or 1 MB/s per shard on write, with 2 MB/s and five shared read calls/s per shard. Use decimal MB conservatively. Both write limits imply six perfectly balanced shards. Start with 16 provisioned shards to keep room for skew and concurrent recovery. Live and archive readers share at most three and one polls per second per shard respectively, leaving a spare call. During catch-up the two readers need about 8 + 5.79 = 13.79 MB/s across 32 MB/s if the archive is current. Check each shard separately.

**Batching and headroom.** At three polls per second across 16 shards, a balanced 8,000 events/s needs about 167 records per poll. Aim to commit each poll as a batch to reduce transaction overhead. At peak, assume the archive reader flushes a file per shard per minute (691,200 files/month), plus 360,000 hourly export batches for 500 tenants. Allow extra requests for manifests and retries. Track real file counts and compact small batches if the allowance is exceeded.

**Where it fails.** At 3,000 bytes/event peak input becomes 17.36 MB/s, above 16 MB/s. Resize before rollout and recalculate storage. More shards alone cannot split a single hot visitor key. Rate-limit pathological keys and isolate affected tenants. A writer below sustained ingress never catches up. Scale or redesign before promotion.

## Can users see an event within five seconds?

Assume the target applies to the 95th percentile of event-to-render time. Confirm this with the product owner. Proposed stage allowances are engineering budgets. Measurements are pending.

| Stage | Budget | How to observe it |
| --- | ---: | --- |
| SDK batching and network | 1.0 s | Synthetic browser sends a traceable event through the unchanged SDK |
| Collector and durable append | 0.4 s | Server receipt to stream confirmation |
| Reader wait and normalization | 0.6 s | Confirmation to batch processing |
| Database commit and visible buckets | 0.8 s | Batch start to committed counter |
| Dashboard poll, query and paint | 1.2 s | One-second polling plus query and render |
| **Total** | **4.0 s** | **1.0 s margin to the limit** |

Time the full journey on one synthetic browser clock. Measure p95 and p99 directly. Summing stage percentiles would misstate end-to-end latency. Also publish receipt-to-visible lag and the share of unreliable client clocks. If the unchanged SDK batches beyond the available budget, report the full-path miss and negotiate the target. Never silently start the customer clock at receipt.

## Monthly AWS estimate

US East (N. Virginia), Linux/x86, on-demand rates, 720 hours. The linked AWS price files supply unit rates. Quantities are planning assumptions. The database price includes its standby. No discounts are assumed.

| Component | Rate × quantity | Estimated USD |
| --- | --- | ---: |
| [Kinesis provisioned plus seven-day retention](https://aws.amazon.com/kinesis/data-streams/pricing/) | 16 × 720 × ($0.015 + $0.020) | 403.20 |
| Kinesis PUTs | 1,640.625 million × $0.014 per million, under 25 KB each | 22.97 |
| [RDS PostgreSQL](https://aws.amazon.com/rds/postgresql/pricing/) db.r6g.2xlarge Multi-AZ | 720 × $1.798 | 1,294.56 |
| Multi-AZ gp3 storage | 2,048 GB-month × $0.23 | 471.04 |
| [Fargate](https://aws.amazon.com/fargate/pricing/) collectors, workers and API | 12 tasks × 2,592,000 s × (2 vCPU × $0.000011244 + 4 GB × $0.000001235) | 853.12 |
| [S3 Standard](https://aws.amazon.com/s3/pricing/) recovery and export staging | 2,000 GB-month × $0.023 + 2 million PUTs × $0.000005 | 56.00 |
| **Priced subtotal** | **Rounded to cents** | **3,100.89** |

Rate lookup keys in the AWS US East CSV catalogs checked on 2026-12-26. Search the SKU column and confirm the on-demand price before relying on the model.

- [Kinesis](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonKinesis/current/us-east-1/index.csv) · 7RXVY4V5SG8NQC38, 9DT967X6YQX3AYMB, MAFXKQJ2YAQM6UDY.
- [RDS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-east-1/index.csv) · FS5J8D2WNXYZZUBS and J7S7KD4WFDNQWKNX for Multi-AZ PostgreSQL gp3.
- [S3](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/us-east-1/index.csv) · WP9ANXZGBYYSGJEA and E9YHNFENF4XQBZR6.

**Planning scenario.** Assume $1,500 for network traffic, load balancing and warehouse egress, $1,000 for monitoring, backups and keys, and $500 for other requests, compute bursts and extra I/O. These are allowances. Add a 30% contingency to the new stack. ($3,100.89 + $3,000) × 1.30 = **$7,931.16/month**. If legacy infrastructure costs $12,000 during overlap, total spend is **$19,931.16/month**. The legacy bill is unknown. At this estimate all existing and other unmodeled costs combined must stay below **$42,068.84**. Check actual billing, export volume, support, taxes and any company-paid warehouse charges before approval.

## Acceptance test for the proposed system

1. Seed eight days of representative data. Run 500 tenants with one supplying 40% of traffic across many visitors. Add a separate hot-key test. Exercise 500 concurrent dashboards polling once per second with exports enabled.
2. Run baseline for 30 minutes, peak for 15 minutes and recovery for 30 minutes. Measure end-to-end latency, slowest shard, database locks, write-ahead log growth, query latency, storage and duplicate actions. Require p95 under five seconds per active cohort and zero unexplained accepted-ID gaps after reconciliation.
3. In a separate fault run, stop the live reader for five minutes at peak, keep archiving and sustain peak through recovery. Time the drain against the 785-second estimate. Require recovery within 15 minutes after restart and no duplicate actions. Report outage latency separately and include the missed intervals in the overall availability report.
4. If the writer cannot sustain 8,000 events/s during recovery, tune batches and counter contention, retest and price the next size. If dashboard reads are the cause, isolate the read projection. Follow the [rollback gates](RUNBOOK.md) until the evidence supports a change.
