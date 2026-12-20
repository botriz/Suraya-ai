# Suraya — Portable Core and Infrastructure Independence

**Status:** Architecture baseline; no infrastructure migration is performed by this document.
**Scope:** Suraya application, Digital World, citizen identity, data, and future independent hosting.

## 1. Non-negotiable design rules

1. **The application owns its domain logic.** Render is a current hosting provider, not a required part of the product architecture.
2. **PostgreSQL is the portable system of record.** Use standard PostgreSQL features and versioned, additive SQL migrations. Do not make business rules depend on provider-specific database APIs.
3. **The application is containerized.** The same reviewed Docker image must be runnable on Render, a future VPS, or another OCI-compatible host.
4. **Configuration is external.** Runtime configuration comes from environment variables or a secret manager. No domain name, host address, provider token, or secret is embedded in application code.
5. **Public APIs are versioned.** The website, mobile PWA, independent wallet client, and future third-party clients must use documented API contracts rather than reach into internal tables.
6. **Data is exportable.** User data, public world data, audit events, and financial records must have documented export formats and restore procedures.
7. **No provider-specific feature is a single point of failure.** Email, object storage, queues, payment rails, identity, and RPC are behind application-owned interfaces.

## 2. Target logical architecture

```text
Web / PWA / Android / Public Wallet Client
                  |
           HTTPS + API v1
                  |
       Suraya Application Core
       |        |          |
   Identity   World      Service APIs
       |        |          |
       +---- Domain Events ----+
                  |
        Provider Adapter Layer
        |        |          |
    PostgreSQL  Object     Queue
    (portable)  Storage    (optional)
                  |
       Wallet & Ledger Boundary
                  |
      Future Independent Chain
   RPC / Validators / Explorer / Indexer
```

The diagram is a target boundary, not a statement that all components currently exist. The independent chain remains a future subsystem and must not be required for the core world to start.

## 3. Current portability baseline

- Runtime: Node.js 20+ in the repository Dockerfile.
- Database: PostgreSQL, with schema changes tracked in `migrations/`.
- Local/self-host target: `compose.yaml` runs the application and PostgreSQL with a named persistent volume.
- Health endpoints: `/health` and `/ready`.
- Secrets: injected at runtime; never stored in Git or frontend assets.
- CI: tests and Docker validation run before merge.
- Deployment: GitHub main branch currently deploys to Render. This is a deployment adapter, not the canonical source of truth.

**Important:** `docker-compose.yml` is a legacy chain-only experiment and is not the supported Suraya deployment. Use `compose.yaml` and `DEPLOYMENT.md`. Do not start the legacy file or its old blockchain script.

## 4. Future migration runbook

A move to a dedicated domain and independent server must be a controlled migration, not a DNS-only change.

### Phase A — Prepare

- Select a VPS only after sustainable income and an approved budget exist.
- Provision a supported Linux host, firewall, HTTPS reverse proxy, Docker runtime, and persistent disk.
- Provision PostgreSQL with a supported major version and tested automated backups.
- Configure all secrets in the target host's protected environment.
- Build the same commit/image used by the current environment.
- Keep the existing Render deployment available as rollback until verification is complete.

### Phase B — Transfer and verify data

- Put writes into a planned maintenance/read-only window.
- Take a PostgreSQL logical backup using `pg_dump -Fc`; record the source schema version and backup checksum.
- Restore into the target database using `pg_restore`; do not copy a live data directory between hosts.
- Verify row counts for critical tables, migration versions, indexes, constraints, foreign keys, and application readiness.
- Test citizen identity signatures, login/session revocation, mission claims, order tracking, and audit-chain continuity against the restored staging copy.
- Do not copy secrets into a database dump. Rotate credentials where appropriate.

### Phase C — Cut over

- Deploy the target application and verify `/health`, `/ready`, API smoke tests, TLS, backups, logs, and monitoring.
- Change DNS only after the target passes verification.
- Keep a documented rollback path. Do not permit simultaneous writes to two independent databases.
- After the DNS transition, monitor errors and database writes before retiring the old host.
- Preserve the original domain and use redirects only after the new domain and TLS are stable.

### Phase D — Operate independently

- Test backup restoration regularly, not merely backup creation.
- Patch the OS, Docker base images, Node.js, and PostgreSQL.
- Maintain least-privilege service credentials, incident response, and off-host encrypted backups.
- Keep provider-specific adapters replaceable.

## 5. Portability acceptance gates

A migration is not complete until all of these are true:

- [ ] A clean host can build and start the same Docker image.
- [ ] A PostgreSQL backup restores into a clean database.
- [ ] All migrations apply idempotently.
- [ ] Core API smoke tests pass on the target.
- [ ] Identity public keys remain valid and private keys remain client-controlled.
- [ ] Audit and financial records reconcile with source totals.
- [ ] DNS/TLS and rollback have been tested.
- [ ] No required runtime dependency points to the old provider.
- [ ] Backup and restore ownership is documented.

## 6. What must not happen

- Do not purchase a domain, VPS, storage, or managed service without explicit budget approval.
- Do not claim that a free host provides 24/7 availability.
- Do not store private keys, seed phrases, recovery codes, or wallet signing secrets on the application server.
- Do not make the world simulation depend on a blockchain node being online.
- Do not use a blockchain as a substitute for ordinary database storage, private profile data, or confidential chat.
