#!/bin/sh
set -eu

echo "Applying Prisma migrations..."
npx prisma migrate deploy

if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "Running idempotent database seed..."
  npx prisma db seed
fi

echo "Starting API server..."
exec node dist/server.js
