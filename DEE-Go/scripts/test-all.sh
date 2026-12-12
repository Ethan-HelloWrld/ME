#!/bin/bash
# Run every live check, then load the three demo parcels.
# Needs the gateway :8080, user :8081 through analytics :8089, and simulation :8090.
# Usage: bash DEE-Go/scripts/test-all.sh

set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"

bash "$DIR/test-health.sh"
bash "$DIR/test-auth.sh"
bash "$DIR/test-invite.sh"
bash "$DIR/test-verify.sh"
bash "$DIR/test-accounts.sh"
bash "$DIR/test-branch-people.sh"
bash "$DIR/test-gateway.sh"
bash "$DIR/test-balance.sh"
bash "$DIR/test-partner.sh"
bash "$DIR/test-label.sh"
bash "$DIR/test-shipment-tracking.sh"
bash "$DIR/test-pickup.sh"
bash "$DIR/test-warehouse.sh"
bash "$DIR/test-routing.sh"
bash "$DIR/test-branch-scope.sh"
bash "$DIR/test-branch-work.sh"
bash "$DIR/test-fleet.sh"
bash "$DIR/test-delay.sh"
bash "$DIR/test-plan.sh"
bash "$DIR/test-proposal.sh"
bash "$DIR/test-plan-apply.sh"
bash "$DIR/test-delay-outcome.sh"
bash "$DIR/test-chat.sh"
bash "$DIR/test-analytics.sh"
bash "$DIR/test-simulation.sh"
bash "$DIR/test-simulation-live.sh"
bash "$DIR/test-notification.sh"
bash "$DIR/test-webhook.sh"
bash "$DIR/test-operations.sh"
bash "$DIR/test-activity.sh"
echo
echo "== demo parcels =="
bash "$DIR/seed-check.sh"
echo
echo "ALL CHECKS PASSED"
