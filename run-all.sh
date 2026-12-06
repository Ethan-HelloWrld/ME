#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

if [[ ! -f .env ]]; then
    echo "Missing .env. Run ./setup.sh and configure DB_PASSWORD and JWT_SECRET first." >&2
    exit 1
fi

if ! docker compose version > /dev/null 2>&1; then
    echo "Docker Compose is required." >&2
    exit 1
fi

if ! docker info > /dev/null 2>&1; then
    echo "Docker is not running or is not accessible." >&2
    exit 1
fi

if ! docker compose --env-file .env up --build --detach --wait --wait-timeout 360; then
    echo "Startup failed. Inspect the services with: docker compose --env-file .env logs" >&2
    exit 1
fi

echo "All services are healthy. API gateway: http://localhost:8080"
echo "Stop the stack with: docker compose --env-file .env down"
