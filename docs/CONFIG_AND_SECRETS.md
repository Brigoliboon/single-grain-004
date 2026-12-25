# Data handling and configuration

The offline command takes a file path. It requires no environment variables, credentials or customer records. Use only the supplied synthetic sample and synthetic test cases.

## Before sharing

Inspect the report for identifiers, client counts, receipt values and malformed input hints. Keep SSH material, bot authentication files, shell history and environment files outside the packet. If a real secret appears, stop distribution, revoke or rotate it with the owner and regenerate clean evidence.

## Proposed service controls

**Before persistence.** Resolve integration scope at the collector. Filter nested properties and URL parameters with an event-specific allowlist. Keep failed parsing out of request logs and store only restricted reason codes and correlation IDs. Separate service roles for ingestion, recovery and per-tenant export. Encrypt traffic and stored data, restrict key access and record administrative access and policy changes.

**Tenant boundaries.** Bind database sessions to the authenticated tenant, enforce row-level policies with a non-bypass application role and include tenant in every unique key, object prefix and manifest. Reset session context on pooled connections. Test identical event and user IDs under two tenants. Attempt cross-tenant reads, exports, deletion and replay in the test environment and require all to fail closed.

**Retention assumptions for sizing.** Seven days in Kinesis, eight days of recent events and deduplication keys in PostgreSQL, 30 days of encrypted recovery objects in S3. Expire export staging after confirmation with a maximum of 48 hours before a fresh build. Keep outstanding action keys and deletion markers beyond any replay or backup window. Privacy and security owners must approve retention, including backup expiry, before live use.

**Deletion workflow.** Authenticate the requester and verify tenant-scoped links before acting. Write a durable suppression marker outside the restore target. Block new sends, replays and exports for affected records. Remove live events, identity edges and pending work. Erase or de-identify subject references in the receipt log. Rewrite affected archive batches, remove obsolete object versions and request downstream deletion with a tracked receipt. Recompute affected aggregates where required.

Retained stream records and backups may survive until expiry. Restrict access and reapply the latest suppression list before restored data becomes readable. Test a restore using a previously erased subject. Track pending expiry, failed downstream requests and legal holds separately. Require an owner to resolve exceptions before closing the request. Retain a minimal audit trail of verification, actions and confirmations.

These are controls to validate with reviewers. No audit, compliance certification or erasure test has been performed.
