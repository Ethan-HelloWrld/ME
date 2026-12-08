#!/bin/bash
# Play the demo against the live services and check the parcel, then the plan.
# Usage: bash DEE-Go/scripts/test-simulation-live.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

http POST "$SIM_URL/simulations/live"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL live simulation HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
beats = [step.get("beat") for step in (body.get("steps") or [])]
expected = ["BOOKED", "ARRIVED", "SORTED", "ROUTED", "BREAKDOWN", "PLAN_READY"]
tracking = ((body.get("steps") or [{}])[0].get("detail") or {}).get("trackingNo") or ""
ok = (
    body.get("status") == "COMPLETED"
    and body.get("scriptVersion") == "live-1"
    and beats == expected
    and str(tracking).startswith("DG")
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL live simulation body $HTTP_BODY"
  exit 1
fi
RUN_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
TRACKING="$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(json.load(sys.stdin)["steps"][0]["detail"]["trackingNo"])')"
PLAN_ID="$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(json.load(sys.stdin)["steps"][-1]["detail"]["planId"])')"
echo "PASS live run $RUN_ID booked $TRACKING"

http GET "$SHIP_URL/shipments/$TRACKING"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL shipment HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$STATUS" != "SORTED" ]; then
  echo "FAIL shipment status expected SORTED got $STATUS"
  exit 1
fi
echo "PASS $TRACKING is SORTED"

http GET "$AI_URL/plans/$PLAN_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
PLAN_STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$PLAN_STATUS" != "PENDING" ]; then
  echo "FAIL plan status expected PENDING got $PLAN_STATUS"
  exit 1
fi
echo "PASS plan $PLAN_ID is pending"
