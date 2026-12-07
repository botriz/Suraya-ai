#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
BACKUP_KEY_FILE="${BACKUP_KEY_FILE:-/etc/suraya/backup.key}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: Docker is required." >&2
  exit 1
fi
if [[ ! -r "$BACKUP_KEY_FILE" ]]; then
  echo "ERROR: Backup key file is not readable: $BACKUP_KEY_FILE" >&2
  exit 1
fi

KEY="$(tr -d '\r\n' < "$BACKUP_KEY_FILE")"
if [[ ! "$KEY" =~ ^[A-Fa-f0-9]{64}$ ]]; then
  echo "ERROR: Backup key must contain exactly 64 hexadecimal characters." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
TMP_DIR="$(mktemp -d)"
cleanup() {
  unset KEY
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASENAME="suraya-postgres-$STAMP"
RAW_DUMP="$TMP_DIR/suraya.dump"
ENCRYPTED="$BACKUP_DIR/$BASENAME.dump.enc"

echo "Creating PostgreSQL custom-format dump..."
docker compose exec -T db sh -ec 'pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom --no-owner --no-privileges' > "$RAW_DUMP"
test -s "$RAW_DUMP"

echo "Validating PostgreSQL archive..."
docker compose exec -T db pg_restore --list - < "$RAW_DUMP" >/dev/null

echo "Encrypting archive with AES-256-GCM..."
docker run --rm --network none \
  -v "$ROOT_DIR/scripts/backup:/scripts:ro" \
  -v "$TMP_DIR:/backup" \
  -e BACKUP_ENCRYPTION_KEY="$KEY" \
  node:20-alpine node /scripts/encrypt.mjs /backup/suraya.dump /backup/suraya.dump.enc

install -m 600 "$TMP_DIR/suraya.dump.enc" "$ENCRYPTED"
(
  cd "$BACKUP_DIR"
  sha256sum "$BASENAME.dump.enc" > "$BASENAME.sha256"
)
chmod 600 "$ENCRYPTED" "$BACKUP_DIR/$BASENAME.sha256"

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'suraya-postgres-*.dump.enc' -mtime "+$RETENTION_DAYS" -delete
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'suraya-postgres-*.sha256' -mtime "+$RETENTION_DAYS" -delete

unset KEY
echo "Encrypted backup created: $ENCRYPTED"
echo "Checksum created: $BACKUP_DIR/$BASENAME.sha256"
echo "Copy both files to a separate trusted location; this VPS is not an off-site backup."
