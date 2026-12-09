#!/bin/bash
# Fail if the gateway, user, shipment, tracking, warehouse, fleet, routing, notification, ai-agent, analytics, or simulation is not up.
# Usage: bash DEE-Go/scripts/test-health.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

check() {
  local name="$1" url="$2" i
  # A published port with no JVM behind it returns curl 52. Wait through startup
  # instead of failing the suite on the first empty reply.
  for i in $(seq 1 36); do
    if http GET "$url/actuator/health" \
      && [ "$HTTP_CODE" = "200" ] \
      && printf '%s' "$HTTP_BODY" | grep -q '"status":"UP"'; then
      echo "PASS $name is UP"
      return 0
    fi
    echo "waiting for $name ($i/36)"
    sleep 5
  done
  echo "FAIL $name health HTTP ${HTTP_CODE:-000} ${HTTP_BODY:-}"
  exit 1
}

check api-gateway "$GATEWAY_URL"
check user-service "$USER_URL"
check shipment-service "$SHIP_URL"
check tracking-service "$TRACK_URL"
check warehouse-service "$WH_URL"
check fleet-service "$FLEET_URL"
check routing-service "$ROUTE_URL"
check notification-service "$NOTIFY_URL"
check ai-agent-service "$AI_URL"
check analytics-service "$ANALYTICS_URL"
check simulation-service "$SIM_URL"
