#!/usr/bin/env bash
# Local Postgres and Redis in Podman, bound to loopback. Dev and test only.
set -euo pipefail
case "${1:-up}" in
  up)
    podman container exists 3rike-postgres || podman create --name 3rike-postgres \
      -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=rike_connect \
      docker.io/library/postgres:18-alpine >/dev/null
    podman container exists 3rike-redis || podman create --name 3rike-redis \
      -p 127.0.0.1:56379:6379 docker.io/library/redis:7-alpine >/dev/null
    podman start 3rike-postgres 3rike-redis >/dev/null
    until podman exec 3rike-postgres pg_isready -U postgres -h 127.0.0.1 -q; do sleep 0.5; done
    ;;
  down) podman stop 3rike-postgres 3rike-redis >/dev/null ;;
esac
