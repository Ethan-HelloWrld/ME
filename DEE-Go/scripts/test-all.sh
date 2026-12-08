#!/bin/bash
# Run every live check, then load the three demo parcels.
# Needs user-service :8081, shipment-service :8082, tracking-service :8083, and warehouse-service :8084.
# Usage: bash DEE-Go/scripts/test-all.sh

set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"

bash "$DIR/test-health.sh"
bash "$DIR/test-auth.sh"
bash "$DIR/test-shipment-tracking.sh"
bash "$DIR/test-warehouse.sh"
echo
echo "== demo parcels =="
bash "$DIR/seed-check.sh"
echo
echo "ALL CHECKS PASSED"
