#!/bin/bash
# A booking is ready for a courier, or held until the branch releases it.
# Usage: bash DEE-Go/scripts/test-pickup.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
BRANCH="$STAMP"

book() {
  local extra="$1"
  http POST "$SHIP_URL/shipments" "{
    \"organizationId\": 1,
    \"branchId\": $BRANCH,
    \"senderName\": \"Pickup Co\",
    \"senderAddress\": \"12 Warehouse Rd\",
    \"recipientName\": \"Ada Ready\",
    \"recipientPhone\": \"555-0171\",
    \"recipientAddress\": \"88 Market St\",
    \"weightKg\": 1.0
    $extra
  }"
}

book ""
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL book HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CREATED" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get pickup)" != "READY" ]; then
  echo "FAIL default booking $HTTP_BODY"
  exit 1
fi
READY_NO="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
echo "PASS a booking is ready unless it is held"

book ", \"pickup\": \"HELD\""
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL held without a reason expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a held parcel needs a reason"

book ", \"pickup\": \"LATER\""
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad pickup expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS pickup is ready or held"

book ", \"pickup\": \"HELD\", \"holdReason\": \"NOT_AT_BRANCH\""
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL held book HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
HELD_NO="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
if [ "$(printf '%s' "$HTTP_BODY" | json_get pickup)" != "HELD" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get holdReason)" != "NOT_AT_BRANCH" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CREATED" ]; then
  echo "FAIL held row $HTTP_BODY"
  exit 1
fi
echo "PASS a held booking stays created and keeps its reason"

http GET "$SHIP_URL/shipments?branchId=$BRANCH&pickup=READY"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
nos = [row.get("trackingNo") for row in rows]
sys.exit(0 if sys.argv[1] in nos and sys.argv[2] not in nos else 1)
' "$READY_NO" "$HELD_NO"; then
  echo "FAIL ready list $HTTP_BODY"
  exit 1
fi
echo "PASS the courier list is the ready parcels"

http POST "$WH_URL/warehouse" "{\"code\":\"WH-PICK-$STAMP\",\"name\":\"Pickup Dock\",\"address\":\"1 Dock St\"}"
WH_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\":\"$HELD_NO\",\"warehouseId\":$WH_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL arrive HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$HELD_NO"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "AT_WAREHOUSE" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get pickup)" != "HELD" ]; then
  echo "FAIL dock did not leave the parcel held $HTTP_BODY"
  exit 1
fi
echo "PASS an arrival does not release a held parcel"

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$HELD_NO\",\"eventType\":\"OUT_FOR_DELIVERY\",\"actorType\":\"COURIER\",\"actorId\":1}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL held pickup expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$HELD_NO"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "AT_WAREHOUSE" ]; then
  echo "FAIL held pickup changed the status $HTTP_BODY"
  exit 1
fi
echo "PASS a courier cannot take a held parcel"

http POST "$SHIP_URL/shipments/$HELD_NO/release"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL release HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get pickup)" != "READY" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "AT_WAREHOUSE" ]; then
  echo "FAIL released row $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("holdReason") is None)')" != "True" ]; then
  echo "FAIL hold reason remained $HTTP_BODY"
  exit 1
fi
echo "PASS release makes the parcel ready and leaves its status"

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$HELD_NO\",\"eventType\":\"OUT_FOR_DELIVERY\",\"actorType\":\"COURIER\",\"actorId\":1}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL pickup after release HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$HELD_NO"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "OUT_FOR_DELIVERY" ]; then
  echo "FAIL pickup status $HTTP_BODY"
  exit 1
fi
echo "PASS a released parcel can be taken"

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$READY_NO\",\"eventType\":\"DELIVERED\",\"actorType\":\"COURIER\",\"actorId\":1}"
http POST "$SHIP_URL/shipments/$READY_NO/release"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL release of a delivered parcel expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a closed parcel cannot be released"

echo "PICKUP CHECKS PASSED"
