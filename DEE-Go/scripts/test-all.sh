#!/bin/bash
# Run every live check, then load the three demo parcels.
# Needs user :8081, shipment :8082, tracking :8083, warehouse :8084, fleet :8085, routing :8086, notification :8087, and ai-agent :8088.
# Usage: bash DEE-Go/scripts/test-all.sh

set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"

bash "$DIR/test-health.sh"
bash "$DIR/test-auth.sh"
bash "$DIR/test-shipment-tracking.sh"
bash "$DIR/test-warehouse.sh"
bash "$DIR/test-routing.sh"
bash "$DIR/test-fleet.sh"
bash "$DIR/test-delay.sh"
bash "$DIR/test-plan.sh"
bash "$DIR/test-proposal.sh"
bash "$DIR/test-notification.sh"
echo
echo "== demo parcels =="
bash "$DIR/seed-check.sh"
echo
echo "ALL CHECKS PASSED"
