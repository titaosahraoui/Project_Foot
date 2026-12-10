#!/bin/sh
# Container entrypoint for the API (apps/api/Dockerfile).
# MIGRATE_ON_START=true applies pending migrations first. Render's free plan has no
# pre-deploy command, so the pilot migrates here; a failed migration stops the start.
set -e
if [ "$MIGRATE_ON_START" = "true" ]; then
  ./node_modules/.bin/prisma migrate deploy
fi
exec node dist/main.js
