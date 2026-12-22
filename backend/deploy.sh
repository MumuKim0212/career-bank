#!/usr/bin/env bash
# Update and restart the backend on the mini PC: ./deploy.sh
# Existing DB: run `alembic stamp 0001` once first (docs/cutover.md, step 5).
set -euo pipefail
cd "$(dirname "$0")"

# A function, so bash has read all of it before git pull can change this file.
main() {
  local dc="docker compose -f docker-compose.prod.yml"
  git pull --ff-only
  $dc build
  $dc run --rm --no-deps api alembic upgrade head # does nothing when the DB is up to date
  $dc up -d --wait || { $dc logs --tail 50 api; exit 1; }
  echo "OK: http://localhost:9602/health"
}
main
exit
