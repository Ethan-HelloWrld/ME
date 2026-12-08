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

# Eleven images are saved at once. A full disk makes that write fail with
# "input/output error" on Docker's meta.db after the compile has already finished.
avail_kb="$(df -k /System/Volumes/Data | awk 'NR==2 {print $4}')"
if [[ "${avail_kb:-0}" -lt 5242880 ]]; then
    echo "Need at least 5GB free before building images. About $((avail_kb / 1024))MB is free." >&2
    exit 1
fi

# Nacos stays off unless you pass --profile nacos. The checks talk to each
# service port directly, and they wait until user, shipment, tracking,
# warehouse, and notification answer. --wait is not used: the other services can still be
# starting after those four are ready.
if ! docker compose --env-file .env up --build --detach; then
    echo "Startup failed. Inspect the services with: docker compose --env-file .env logs" >&2
    exit 1
fi

echo "Stack is starting. Running the live checks."
bash DEE-Go/scripts/test-all.sh
