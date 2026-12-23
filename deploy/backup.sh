#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/services/api/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/melon}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-}"
BACKUP_S3_URI="${BACKUP_S3_URI:-}"

if [ "${#BACKUP_ENCRYPTION_KEY}" -lt 32 ]; then
  echo "BACKUP_ENCRYPTION_KEY debe tener al menos 32 caracteres" >&2
  exit 1
fi
if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || [ "$RETENTION_DAYS" -lt 1 ]; then
  echo "RETENTION_DAYS debe ser un entero positivo" >&2
  exit 1
fi
command -v openssl >/dev/null
command -v docker >/dev/null
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$BACKUP_DIR/melon-$stamp.pgdump.enc"
temporary="$target.tmp"
trap 'rm -f "$temporary"' EXIT

# Las credenciales se resuelven dentro del contenedor, donde Compose ya las
# inyecta. Así el respaldo no depende de variables exportadas en el shell.
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T db \
  sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-privileges' \
  | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 600000 -pass env:BACKUP_ENCRYPTION_KEY -out "$temporary"
mv "$temporary" "$target"
chmod 600 "$target"

if [ -n "$BACKUP_S3_URI" ]; then
  command -v aws >/dev/null
  aws s3 cp "$target" "$BACKUP_S3_URI/" --sse AES256 --only-show-errors
fi
find "$BACKUP_DIR" -type f -name 'melon-*.pgdump.enc' -mtime "+$RETENTION_DAYS" -delete
printf 'Respaldo cifrado creado: %s\n' "$target"
trap - EXIT
