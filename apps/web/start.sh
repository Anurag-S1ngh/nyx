#!/bin/sh
# Cold start: apply migrations, load the catalog (idempotent), serve.
set -e
mkdir -p "${STORAGE_DIR:-/data/storage}"
cd /app/packages/db && bunx drizzle-kit migrate
cd /app/apps/web && bun scripts/garments.ts seed garments.json
exec bunx next start --hostname 0.0.0.0 --port "${PORT:-3000}"
