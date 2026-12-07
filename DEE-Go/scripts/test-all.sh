#!/bin/bash
# Run every live check, then load the three demo parcels.
# Needs user-service :8081, shipment-service :8082, and tracking-service :8083.
# Usage: bash DEE-Go/scripts/test-all.sh

set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"

bash "$DIR/test-health.sh"
bash "$DIR/test-auth.sh"
bash "$DIR/test-shipment-tracking.sh"
echo
echo "== demo parcels =="
bash "$DIR/seed-check.sh"
echo
echo "ALL CHECKS PASSED"
