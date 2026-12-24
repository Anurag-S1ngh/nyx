#!/bin/sh
# Create the database, catalog and sample try-ons if missing, then serve.
# The image build runs "start.sh setup", so a host with no disk starts ready.
set -e
if [ ! -f /data/nyx.db ]; then
  mkdir -p "${STORAGE_DIR:-/data/storage}"
  (cd /app/packages/db && bunx drizzle-kit migrate)
  cd /app/apps/web
  bun scripts/garments.ts seed garments.json
  bun scripts/garments.ts demo
fi
[ "$1" = setup ] && exit 0
cd /app/apps/web
exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port "${PORT:-3000}"
