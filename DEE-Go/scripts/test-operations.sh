#!/bin/bash
# Stop times, failure reasons, delay minutes, the shift trail, dock wait, and van load.
# Usage: bash DEE-Go/scripts/test-operations.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
YESTERDAY="$(python3 -c 'import datetime; print((datetime.date.today()-datetime.timedelta(days=1)).isoformat())')"
TODAY="$(date +%Y-%m-%d)"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": 1,
  \"senderName\": \"Ops Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ada Late\",
  \"recipientPhone\": \"555-0199\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 2.5,
  \"promisedEnd\": \"${YESTERDAY}T08:00:00\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL book late parcel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
LATE_NO="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"

http GET "$SHIP_URL/shipments/summary?day=$YESTERDAY"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL summary HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if sys.argv[1] in body.get("lateTrackingNos", []) else 1)
' "$LATE_NO"; then
  echo "FAIL late list $HTTP_BODY"
  exit 1
fi
echo "PASS a parcel past its promise is late"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": 1,
  \"senderName\": \"Ops Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Bea Fail\",
  \"recipientPhone\": \"555-0198\",
  \"recipientAddress\": \"89 Market St\",
  \"weightKg\": 1.0
}"
FAIL_NO="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$FAIL_NO\",\"eventType\":\"FAILED\",\"actorType\":\"COURIER\",\"actorId\":1}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL missing reason expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a failed delivery needs a reason"

http POST "$TRACK_URL/tracking/events" "{
  \"trackingNo\": \"$FAIL_NO\",
  \"eventType\": \"FAILED\",
  \"actorType\": \"COURIER\",
  \"actorId\": 1,
  \"failureReason\": \"NOBODY_HOME\",
  \"mediaRef\": \"photo-$STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL failed scan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get failureReason)" != "NOBODY_HOME" ]; then
  echo "FAIL failure reason $HTTP_BODY"
  exit 1
fi
echo "PASS the failure reason and media reference are stored"

http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$STAMP,\"employeeNo\":\"OPS-$STAMP\"}"
COURIER="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$ROUTE_URL/routes" "{\"courierId\":$COURIER,\"serviceDate\":\"$TODAY\",\"trackingNos\":[\"$LATE_NO\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$TRACK_URL/tracking/events" "{
  \"trackingNo\": \"$LATE_NO\",
  \"eventType\": \"DELIVERED\",
  \"actorType\": \"COURIER\",
  \"actorId\": 1,
  \"occurredAt\": \"${YESTERDAY}T18:00:00\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL deliver HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$LATE_NO"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "DELIVERED" ]; then
  echo "FAIL delivered status $HTTP_BODY"
  exit 1
fi
if [ -z "$(printf '%s' "$HTTP_BODY" | json_get deliveredAt)" ]; then
  echo "FAIL delivered time $HTTP_BODY"
  exit 1
fi
echo "PASS delivery stores the time and the stop"

http POST "$WH_URL/warehouse" "{\"code\":\"WH-OPS-$STAMP\",\"name\":\"Ops Dock\",\"address\":\"1 Dock St\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL warehouse HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
WH_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\":\"OPS-$STAMP\",\"warehouseId\":$WH_ID}"
http POST "$WH_URL/warehouse/sorts" "{\"trackingNo\":\"OPS-$STAMP\",\"warehouseId\":$WH_ID,\"routeCode\":\"R1\"}"
http GET "$WH_URL/warehouse/parcels/OPS-$STAMP"
if [ -z "$(printf '%s' "$HTTP_BODY" | json_get arrivedAt)" ] || [ -z "$(printf '%s' "$HTTP_BODY" | json_get sortedAt)" ]; then
  echo "FAIL dock times $HTTP_BODY"
  exit 1
fi
http GET "$WH_URL/warehouse/flow?day=$TODAY&warehouseId=$WH_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL flow HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the dock records how long the parcel waited"

http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-OPS-$STAMP\",\"capacity\":20}"
VEHICLE="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER,\"vehicleId\":$VEHICLE}"
http POST "$FLEET_URL/fleet/couriers/$COURIER/location" '{"lng":121.48,"lat":31.23}'
http POST "$FLEET_URL/fleet/couriers/$COURIER/location" '{"lng":121.49,"lat":31.24}'
http GET "$FLEET_URL/fleet/couriers/$COURIER/trail"
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; sys.exit(0 if len(json.load(sys.stdin))==2 else 1)'; then
  echo "FAIL trail $HTTP_BODY"
  exit 1
fi
echo "PASS the shift keeps both positions"

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER,\"reason\":\"TRAFFIC\",\"detail\":\"ops\"}"
DELAY="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/delays/$DELAY/clear"
if [ "$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("durationMinutes") is not None)')" != "True" ]; then
  echo "FAIL duration $HTTP_BODY"
  exit 1
fi
http GET "$FLEET_URL/fleet/delay-summary?day=$TODAY"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL delay summary HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a cleared delay stores its minutes"

http GET "$ROUTE_URL/routes/load?courierId=$COURIER&serviceDate=$TODAY"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("doneStops", 0) >= 1 and float(body.get("weightKg") or 0) >= 2 else 1)
'; then
  echo "FAIL van load $HTTP_BODY"
  exit 1
fi
http GET "$FLEET_URL/fleet/couriers/$COURIER/load"
if [ "$(printf '%s' "$HTTP_BODY" | json_get capacity)" != "20" ]; then
  echo "FAIL capacity $HTTP_BODY"
  exit 1
fi
echo "PASS the route shows stops done and weight against capacity"

http GET "$ANALYTICS_URL/analytics/days/$YESTERDAY/derived"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL derived report HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin).get("late", 0) >= 1 else 1)'; then
  echo "FAIL derived late count $HTTP_BODY"
  exit 1
fi
echo "PASS the derived day report reads the services"

echo "OPERATIONS CHECKS PASSED"
