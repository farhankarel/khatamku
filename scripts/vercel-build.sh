#!/usr/bin/env bash
# Vercel build: apply DB migrations (with retries), then build the app.
# Serverless databases (e.g. Prisma Postgres, Neon) can be asleep on the first connection,
# which surfaces as P1001 "Can't reach database server". Retrying rides that out.
set -u

MIGRATE_URL="${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-}}"
if [ -z "$MIGRATE_URL" ]; then
  echo "ERROR: DATABASE_URL is not set. Add the database in Vercel (Storage) or set DATABASE_URL." >&2
  exit 1
fi

attempts=5
for i in $(seq 1 "$attempts"); do
  if DATABASE_URL="$MIGRATE_URL" npx prisma migrate deploy; then
    migrated=1
    break
  fi
  if [ "$i" -lt "$attempts" ]; then
    echo "prisma migrate deploy failed (attempt $i/$attempts). Retrying in 10s..."
    sleep 10
  fi
done
if [ "${migrated:-0}" != "1" ]; then
  echo "ERROR: could not reach/migrate the database after $attempts attempts." >&2
  exit 1
fi

npx prisma generate && npx next build
