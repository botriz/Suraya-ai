# Suraya deployment and VPS operations

This repository contains the canonical public-services backend. The supported self-hosted target is a single Linux VPS running Docker Compose, PostgreSQL, the Node.js API, and Caddy for automatic HTTPS.

## Current application scope

- Public service catalogue and quote-based order intake.
- PostgreSQL-backed order records and operator workflow.
- Health/readiness endpoints: `/health` and `/ready`.
- Optional AI content drafting when an OpenAI-compatible provider is configured.
- Digital-world API remains a read-only foundation.
- Payment processing, customer accounts, social OAuth, and automatic publishing are not production-enabled.

A successful deployment does not activate capabilities that are not implemented.

## VPS sizing

For a low-cost single-host launch, use at least:
- Ubuntu 24.04 LTS (or another supported Linux LTS).
- 2 GB RAM, 1–2 vCPU, and 25–40 GB SSD.
- A domain name with an A record pointing to the VPS public IPv4 address.
- Inbound TCP 22 (preferably restricted to the administrator IP), TCP 80, and TCP 443. PostgreSQL port 5432 must not be exposed publicly.

2 GB RAM is a practical minimum for the app, PostgreSQL, and Caddy together; it is not a high-availability configuration. Keep an independent encrypted backup outside this VPS.

## Required environment

Copy the example file and edit it:

```bash
cp .env.example .env
chmod 600 .env
```

Generate separate random secrets (do not reuse a password or send them in chat):

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Use the first value for `POSTGRES_PASSWORD` and the second for `SURAYA_OPERATOR_TOKEN`. Set `CADDY_DOMAIN` to the real domain whose DNS points to this VPS. Keep `AI_API_KEY` empty unless a provider is intentionally configured. Leave `SURAYA_AGENT_ENABLED=false`.

## Deploy with Docker Compose

Install Docker Engine and the Docker Compose plugin from Docker's official instructions for the selected Linux distribution. Then, from the repository root:

```bash
docker compose config --quiet
docker compose pull
docker compose up -d --build
docker compose ps
```

Caddy listens on ports 80 and 443, obtains and renews HTTPS certificates, and proxies requests to the app. The Node API is exposed only inside the Compose network. PostgreSQL has no public port and stores data in the named volume `suraya_pgdata`.

Verify:

```bash
curl -fsS https://YOUR_DOMAIN/health
curl -fsS https://YOUR_DOMAIN/ready
curl -fsS https://YOUR_DOMAIN/api/status
```

Replace `YOUR_DOMAIN` with the configured domain. `/health` checks process liveness; `/ready` checks the database-backed readiness. Do not accept orders until `/ready` and `/api/status` report the expected healthy state.

## Encrypted local database backup

The script `scripts/backup/backup-vps.sh` creates a PostgreSQL custom-format dump, validates it, encrypts it with AES-256-GCM, writes a SHA-256 checksum, and retains the configured number of days locally.

Create a 32-byte key file readable only by the administrator:

```bash
sudo install -d -m 700 /etc/suraya
openssl rand -hex 32 | sudo tee /etc/suraya/backup.key >/dev/null
sudo chmod 600 /etc/suraya/backup.key
```

Keep a separate offline copy of this key. Without it, encrypted backups cannot be decrypted. Run a backup:

```bash
sudo BACKUP_KEY_FILE=/etc/suraya/backup.key bash scripts/backup/backup-vps.sh
```

The resulting encrypted archive and checksum are written under `backups/`. Copy both to a separate trusted storage location. A backup on the same VPS is not disaster recovery. Never delete the only copy of the old Render database or its backup until a restore has been tested.

## Restore

Restore is deliberately a separate, operator-controlled procedure. First decrypt the archive with the offline key, verify the checksum and `pg_restore --list`, then restore into a new empty PostgreSQL database. Do not use `--clean` or overwrite a live database without an explicit, reviewed recovery plan.

## Firewall and security

- Allow SSH only from trusted administrator IPs where possible.
- Allow public TCP 80 and 443 for Caddy and certificate issuance.
- Do not open 5432 or the Node app port to the public internet.
- Use SSH keys; disable password SSH login after confirming key access.
- Keep the operating system and Docker images updated.
- Keep `.env` and the backup key out of Git, logs, screenshots, and chat.
- Configure off-site encrypted backups and test restores regularly.
- This single VPS is a single point of failure; a second host or external backup is required for stronger availability.

## Database schema

The app initializes its core order schema and applies:
- `002_revenue_operations.sql`
- `004_autonomous_agent.sql`
- `001_world_foundation.sql` (optional digital-world capability)

Take a verified backup before any schema upgrade.

## Migration from Render

The Render PostgreSQL instance was previously observed as suspended for billing, and the backup attempt failed because its SSL connection closed unexpectedly. No successful archive has been confirmed. This VPS deployment therefore starts with a new, empty database unless the old database can first be recovered and exported.

Do not point production traffic at the new VPS and do not delete the old Render resource until:
1. The old data recovery possibility has been checked.
2. A backup has been downloaded and its checksum verified, if recovery succeeds.
3. A restore has been tested on a separate empty database.
4. The new VPS passes health, readiness, order-write, and order-read tests.

## Troubleshooting

```bash
docker compose ps
docker compose logs --tail=100 app
docker compose logs --tail=100 db
docker compose logs --tail=100 caddy
```

If Caddy cannot obtain a certificate, check that the domain A/AAAA records point to the VPS and that inbound ports 80/443 are reachable. If the app is not ready, inspect PostgreSQL logs and the app startup logs before retrying.
