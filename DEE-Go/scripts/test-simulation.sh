#!/bin/bash
# Play the demo script, reject an unknown script, and read the run back.
# Usage: bash DEE-Go/scripts/test-simulation.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

http POST "$SIM_URL/simulations" '{"scriptVersion":"nope"}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL unknown script expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown script is rejected"

http POST "$SIM_URL/simulations" '{}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL start simulation HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
RUN_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
beats = [step.get("beat") for step in (body.get("steps") or [])]
expected = ["BOOKED", "ARRIVED", "SORTED", "ROUTED", "BREAKDOWN", "PLAN_READY"]
first = (body.get("steps") or [{}])[0].get("detail") or {}
ok = (
    body.get("status") == "COMPLETED"
    and body.get("scriptVersion") == "demo-1"
    and body.get("finishedAt")
    and beats == expected
    and first.get("trackingNo") == "DG-SIM-1001"
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL simulation body $HTTP_BODY"
  exit 1
fi
echo "PASS simulation $RUN_ID played demo-1"

http GET "$SIM_URL/simulations/$RUN_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL get simulation HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
AGAIN="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$AGAIN" != "$RUN_ID" ]; then
  echo "FAIL read back expected id $RUN_ID got $AGAIN"
  exit 1
fi
echo "PASS the run can be read back"

http POST "$SIM_URL/simulations" '{}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second simulation HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
SECOND="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$SECOND" = "$RUN_ID" ]; then
  echo "FAIL a second click reused run $RUN_ID"
  exit 1
fi
echo "PASS a second click starts run $SECOND"

http GET "$SIM_URL/simulations/999999999"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown run expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown run is rejected"
