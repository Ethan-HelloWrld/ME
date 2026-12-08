#!/bin/bash
# Sample data for the live services. Needs user :8081 through analytics :8089, and simulation :8090.
# Usage: bash DEE-Go/scripts/seed-check.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

EMAIL="demo.shipper@deego.test"
PASSWORD="secret12"

require_up() {
  local name="$1" url="$2"
  if ! http GET "$url/actuator/health"; then
    echo "FAIL $name did not answer at $url/actuator/health"
    exit 1
  fi
  if [ "$HTTP_CODE" != "200" ] || ! printf '%s' "$HTTP_BODY" | grep -q '"status":"UP"'; then
    echo "FAIL $name health HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  echo "PASS $name is UP"
}

echo "== health =="
require_up user-service "$USER_URL"
require_up shipment-service "$SHIP_URL"
require_up tracking-service "$TRACK_URL"
require_up warehouse-service "$WH_URL"
require_up fleet-service "$FLEET_URL"
require_up routing-service "$ROUTE_URL"
require_up notification-service "$NOTIFY_URL"
require_up ai-agent-service "$AI_URL"
require_up analytics-service "$ANALYTICS_URL"
require_up simulation-service "$SIM_URL"

echo "== account =="
REG=$(curl -s -X POST "$USER_URL/auth/register" \
  -H 'Content-Type: application/json' \
  -d "{
    \"email\": \"$EMAIL\",
    \"password\": \"$PASSWORD\",
    \"fullName\": \"Ada Shipper\",
    \"role\": \"CUSTOMER\",
    \"organizationName\": \"Ada Candles Co\"
  }")

if ! echo "$REG" | python3 -c 'import json,sys; json.load(sys.stdin)["organizationId"]' >/dev/null 2>&1; then
  REG=$(curl -s -X POST "$USER_URL/auth/login" \
    -H 'Content-Type: application/json' \
    -d "{\"email\": \"$EMAIL\", \"password\": \"$PASSWORD\"}")
fi

if ! printf '%s' "$REG" | python3 -c 'import json,sys; json.load(sys.stdin)["organizationId"]' >/dev/null 2>&1; then
  echo "FAIL register/login did not return an organization. Response:"
  echo "$REG"
  exit 1
fi
ORG_ID=$(printf '%s' "$REG" | json_get organizationId)
USER_ID=$(printf '%s' "$REG" | json_get userId)
echo "organizationId=$ORG_ID userId=$USER_ID"

echo "== warehouse =="
WH=$(curl -s -X POST "$WH_URL/warehouse" \
  -H 'Content-Type: application/json' \
  -d '{
    "code": "WH-1",
    "name": "DEE-Go Central",
    "address": "12 Warehouse Rd",
    "lat": 31.2304,
    "lng": 121.4737
  }')
if ! printf '%s' "$WH" | python3 -c 'import json,sys; json.load(sys.stdin)["id"]' >/dev/null 2>&1; then
  echo "FAIL open warehouse. Response:"
  echo "$WH"
  exit 1
fi
WH_ID=$(printf '%s' "$WH" | json_get id)
echo "warehouseId=$WH_ID"

create_shipment() {
  local sender_name="$1" sender_address="$2" recipient_name="$3" recipient_phone="$4"
  local recipient_address="$5" weight="$6" notes="$7" order_no="$8"
  curl -s -X POST "$SHIP_URL/shipments" \
    -H 'Content-Type: application/json' \
    -d "{
      \"organizationId\": $ORG_ID,
      \"customerUserId\": $USER_ID,
      \"externalOrderNo\": \"$order_no\",
      \"senderName\": \"$sender_name\",
      \"senderPhone\": \"555-0100\",
      \"senderAddress\": \"$sender_address\",
      \"recipientName\": \"$recipient_name\",
      \"recipientPhone\": \"$recipient_phone\",
      \"recipientAddress\": \"$recipient_address\",
      \"warehouseId\": 1,
      \"weightKg\": $weight,
      \"notes\": \"$notes\"
    }"
}

scan() {
  local tracking="$1" event="$2" actor="$3"
  curl -s -o /dev/null -w "%{http_code}" -X POST "$TRACK_URL/tracking/events" \
    -H 'Content-Type: application/json' \
    -d "{\"trackingNo\":\"$tracking\",\"eventType\":\"$event\",\"actorType\":\"$actor\",\"actorId\":1}"
}

arrive() {
  local tracking="$1"
  curl -s -o /dev/null -w "%{http_code}" -X POST "$WH_URL/warehouse/arrivals" \
    -H 'Content-Type: application/json' \
    -d "{\"trackingNo\":\"$tracking\",\"warehouseId\":$WH_ID}"
}

sort_parcel() {
  local tracking="$1" route="$2"
  curl -s -o /dev/null -w "%{http_code}" -X POST "$WH_URL/warehouse/sorts" \
    -H 'Content-Type: application/json' \
    -d "{\"trackingNo\":\"$tracking\",\"warehouseId\":$WH_ID,\"routeCode\":\"$route\",\"waveCode\":\"AM\"}"
}

echo "== shipments =="
S1=$(create_shipment "Ada Candles Co" "12 Warehouse Rd" "Ben Buyer" "555-0199" "88 Market St" 2.5 "Box of candles, keep upright" "ORD-1001")
S2=$(create_shipment "Ada Candles Co" "12 Warehouse Rd" "Chen Li" "555-0144" "4 River Lane" 1.2 "Paperback books" "ORD-1002")
S3=$(create_shipment "Ada Candles Co" "12 Warehouse Rd" "Noor Hassan" "555-0177" "19 Garden Court" 0.8 "Loose tea tins" "ORD-1003")

T1=$(printf '%s' "$S1" | json_get trackingNo)
T2=$(printf '%s' "$S2" | json_get trackingNo)
T3=$(printf '%s' "$S3" | json_get trackingNo)
echo "candles  $T1"
echo "books    $T2"
echo "tea      $T3"

echo "== scans =="
echo "candles BOOKED $(scan "$T1" BOOKED CUSTOMER) ARRIVED $(arrive "$T1") SORTED $(sort_parcel "$T1" R-EAST)"
echo "books   BOOKED $(scan "$T2" BOOKED CUSTOMER) ARRIVED $(arrive "$T2") OUT_FOR_DELIVERY $(scan "$T2" OUT_FOR_DELIVERY COURIER)"
echo "tea     BOOKED $(scan "$T3" BOOKED CUSTOMER) ARRIVED $(arrive "$T3") OUT_FOR_DELIVERY $(scan "$T3" OUT_FOR_DELIVERY COURIER) DELIVERED $(scan "$T3" DELIVERED COURIER)"

echo "== notifications =="
NOTES=$(curl -s "$NOTIFY_URL/notifications?target=$T1")
if ! printf '%s' "$NOTES" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
keys = {r.get("templateKey") for r in rows}
missing = [k for k in ("SCAN_BOOKED", "SCAN_ARRIVED", "SCAN_SORTED") if k not in keys]
sys.exit(0 if not missing else 1)
'; then
  echo "FAIL candles missing a scan notification. Response:"
  echo "$NOTES"
  exit 1
fi
echo "PASS candles has BOOKED, ARRIVED, and SORTED messages"

HOOK=$(curl -s -X POST "$NOTIFY_URL/webhooks" \
  -H 'Content-Type: application/json' \
  -d "{
    \"organizationId\": $ORG_ID,
    \"url\": \"https://partner.example/deego\",
    \"secret\": \"demo-secret\",
    \"eventTypes\": \"SCAN_ARRIVED,DELAY_APPROVED\"
  }")
if ! printf '%s' "$HOOK" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("enabled") is True and body.get("eventTypes") == "SCAN_ARRIVED,DELAY_APPROVED"
sys.exit(0 if ok else 1)
'; then
  echo "FAIL webhook."
  echo "$HOOK"
  exit 1
fi
echo "PASS webhook $(printf '%s' "$HOOK" | json_get id) is waiting for partner events"

echo "== route =="
TODAY="$(date +%Y-%m-%d)"
ROUTE=$(curl -s -X POST "$ROUTE_URL/routes" \
  -H 'Content-Type: application/json' \
  -d "{
    \"courierId\": 7,
    \"serviceDate\": \"$TODAY\",
    \"trackingNos\": [\"$T1\", \"$T2\", \"$T3\"]
  }")
if ! printf '%s' "$ROUTE" | python3 -c 'import json,sys; json.load(sys.stdin)["id"]' >/dev/null 2>&1; then
  echo "FAIL create route. Response:"
  echo "$ROUTE"
  exit 1
fi
ROUTE_ID=$(printf '%s' "$ROUTE" | json_get id)
MAP=$(curl -s "$ROUTE_URL/routes/$ROUTE_ID/map")
if ! printf '%s' "$MAP" | python3 -c '
import json, sys
body = json.load(sys.stdin)
stops = body.get("stops") or []
sys.exit(0 if body.get("status") == "PLANNED" and len(stops) == 3 and body.get("polyline") else 1)
'; then
  echo "FAIL route map. Response:"
  echo "$MAP"
  exit 1
fi
echo "PASS route $ROUTE_ID has 3 stops"

echo "== fleet =="
COURIER=$(curl -s -X POST "$FLEET_URL/fleet/couriers" \
  -H 'Content-Type: application/json' \
  -d "{\"userId\":$USER_ID,\"employeeNo\":\"C-DEMO\",\"phone\":\"555-0142\"}")
VEHICLE=$(curl -s -X POST "$FLEET_URL/fleet/vehicles" \
  -H 'Content-Type: application/json' \
  -d '{"plateNo":"DEE-100","capacity":20}')
if ! printf '%s' "$COURIER" | python3 -c 'import json,sys; json.load(sys.stdin)["id"]' >/dev/null 2>&1 \
  || ! printf '%s' "$VEHICLE" | python3 -c 'import json,sys; json.load(sys.stdin)["id"]' >/dev/null 2>&1; then
  echo "FAIL open courier or vehicle."
  echo "$COURIER"
  echo "$VEHICLE"
  exit 1
fi
COURIER_ID=$(printf '%s' "$COURIER" | json_get id)
VEHICLE_ID=$(printf '%s' "$VEHICLE" | json_get id)
SHIFT=$(curl -s -X POST "$FLEET_URL/fleet/shifts" \
  -H 'Content-Type: application/json' \
  -d "{\"courierId\":$COURIER_ID,\"vehicleId\":$VEHICLE_ID}")
LOC=$(curl -s -X POST "$FLEET_URL/fleet/couriers/$COURIER_ID/location" \
  -H 'Content-Type: application/json' \
  -d '{"lng":121.4837,"lat":31.2384}')
if ! printf '%s' "$SHIFT" | python3 -c 'import json,sys; json.load(sys.stdin)["id"]' >/dev/null 2>&1 \
  || ! printf '%s' "$LOC" | python3 -c 'import json,sys; print(json.load(sys.stdin)["lat"])' >/dev/null 2>&1; then
  echo "FAIL start shift or save location."
  echo "$SHIFT"
  echo "$LOC"
  exit 1
fi
echo "PASS courier $COURIER_ID is on a shift at $(printf '%s' "$LOC" | json_get lat),$(printf '%s' "$LOC" | json_get lng)"

DELAY=$(curl -s -X POST "$FLEET_URL/fleet/delays" \
  -H 'Content-Type: application/json' \
  -d "{\"courierId\":$COURIER_ID,\"reason\":\"BREAKDOWN\",\"detail\":\"flat tire on the demo van\"}")
if ! printf '%s' "$DELAY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("reason") == "BREAKDOWN" and body.get("vehicleStatus") == "BROKEN" and body.get("clearedAt") is None else 1)
'; then
  echo "FAIL breakdown report."
  echo "$DELAY"
  exit 1
fi
echo "PASS breakdown $(printf '%s' "$DELAY" | json_get id) on vehicle $VEHICLE_ID"

INCIDENT_ID=$(printf '%s' "$DELAY" | json_get id)
PLAN=$(curl -s -X POST "$AI_URL/plans" \
  -H 'Content-Type: application/json' \
  -d "{\"incidentId\":$INCIDENT_ID,\"reason\":\"BREAKDOWN\",\"trackingNos\":[\"$T1\",\"$T2\",\"$T3\"]}")
if ! printf '%s' "$PLAN" | python3 -c '
import json, sys
body = json.load(sys.stdin)
parcels = body.get("rankedParcels") or []
sys.exit(0 if body.get("status") == "PENDING" and body.get("proposedRouteId") is None and len(parcels) == 3 else 1)
'; then
  echo "FAIL delay plan."
  echo "$PLAN"
  exit 1
fi
echo "PASS delay plan $(printf '%s' "$PLAN" | json_get id) is pending"

PLAN_ID=$(printf '%s' "$PLAN" | json_get id)
PROP=$(curl -s -X POST "$ROUTE_URL/routes/proposals" \
  -H 'Content-Type: application/json' \
  -d "{\"delayPlanId\":$PLAN_ID,\"courierId\":7,\"serviceDate\":\"$TODAY\",\"trackingNos\":[\"$T1\",\"$T2\",\"$T3\"]}")
if ! printf '%s' "$PROP" | python3 -c '
import json, sys
body = json.load(sys.stdin)
nos = body.get("trackingNos") or []
sys.exit(0 if body.get("status") == "PENDING" and body.get("routeId") is None and len(nos) == 3 else 1)
'; then
  echo "FAIL proposed route."
  echo "$PROP"
  exit 1
fi
echo "PASS proposed route $(printf '%s' "$PROP" | json_get id) is waiting for a manager"

echo "== chat =="
CHAT=$(curl -s -X POST "$AI_URL/chats" \
  -H 'Content-Type: application/json' \
  -d "{
    \"userId\": $USER_ID,
    \"organizationId\": $ORG_ID,
    \"mode\": \"ANSWER\",
    \"message\": \"Where is parcel $T1?\"
  }")
if ! printf '%s' "$CHAT" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
ok = (
    body.get("mode") == "ANSWER"
    and len(messages) == 2
    and messages[0].get("content") == "Where is parcel " + sys.argv[1] + "?"
    and messages[1].get("role") == "ASSISTANT"
    and messages[1].get("content") == "Parcel " + sys.argv[1] + " is SORTED."
)
sys.exit(0 if ok else 1)
' "$T1"; then
  echo "FAIL chat."
  echo "$CHAT"
  exit 1
fi
echo "PASS chat $(printf '%s' "$CHAT" | json_get id) asked about $T1"

ROLLUP=$(curl -s -X POST "$ANALYTICS_URL/analytics/days" \
  -H 'Content-Type: application/json' \
  -d "{
    \"day\": \"$TODAY\",
    \"delivery\": {\"delivered\": 1, \"onTime\": 1, \"late\": 0, \"failed\": 0},
    \"fleet\": {\"activeCouriers\": 1, \"stopsCompleted\": 0, \"incidents\": 1},
    \"warehouse\": {\"arrived\": 3, \"sorted\": 1, \"backlogPeak\": 1}
  }")
if ! printf '%s' "$ROLLUP" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = (
    body.get("delivery", {}).get("delivered") == 1
    and body.get("fleet", {}).get("incidents") == 1
    and body.get("warehouse", {}).get("arrived") == 3
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL daily report."
  echo "$ROLLUP"
  exit 1
fi
echo "PASS daily report for $TODAY"

YESTERDAY="$(python3 -c 'import datetime; print((datetime.date.today()-datetime.timedelta(days=1)).isoformat())')"
YDAY=$(curl -s -X POST "$ANALYTICS_URL/analytics/days" \
  -H 'Content-Type: application/json' \
  -d "{
    \"day\": \"$YESTERDAY\",
    \"delivery\": {\"delivered\": 1, \"onTime\": 1, \"late\": 0, \"failed\": 0},
    \"fleet\": {\"activeCouriers\": 1, \"stopsCompleted\": 0, \"incidents\": 1},
    \"warehouse\": {\"arrived\": 3, \"sorted\": 1, \"backlogPeak\": 1}
  }")
if ! printf '%s' "$YDAY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("delivery", {}).get("late") == 0 else 1)
'; then
  echo "FAIL yesterday report."
  echo "$YDAY"
  exit 1
fi

LATE=$(curl -s -X POST "$AI_URL/chats" \
  -H 'Content-Type: application/json' \
  -d "{
    \"userId\": $USER_ID,
    \"organizationId\": $ORG_ID,
    \"mode\": \"ANSWER\",
    \"message\": \"How many deliveries are late today?\"
  }")
if ! printf '%s' "$LATE" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
sys.exit(0 if messages and messages[-1].get("content") == "No deliveries are late today." else 1)
'; then
  echo "FAIL late chat."
  echo "$LATE"
  exit 1
fi
echo "PASS chat $(printf '%s' "$LATE" | json_get id) reports no late deliveries"

SIM=$(curl -s -X POST "$SIM_URL/simulations" \
  -H 'Content-Type: application/json' \
  -d '{}')
if ! printf '%s' "$SIM" | python3 -c '
import json, sys
body = json.load(sys.stdin)
beats = [step.get("beat") for step in (body.get("steps") or [])]
expected = ["BOOKED", "ARRIVED", "SORTED", "ROUTED", "BREAKDOWN", "PLAN_READY"]
sys.exit(0 if body.get("status") == "COMPLETED" and body.get("scriptVersion") == "demo-1" and beats == expected else 1)
'; then
  echo "FAIL simulation."
  echo "$SIM"
  exit 1
fi
echo "PASS simulation $(printf '%s' "$SIM" | json_get id) played demo-1"

echo "== check =="
echo "-- $T1 candles (expect SORTED) --"
curl -s "$SHIP_URL/shipments/$T1"; echo
curl -s "$TRACK_URL/tracking/$T1"; echo
echo "-- $T2 books (expect OUT_FOR_DELIVERY) --"
curl -s "$SHIP_URL/shipments/$T2"; echo
curl -s "$TRACK_URL/tracking/$T2"; echo
echo "-- $T3 tea (expect DELIVERED) --"
curl -s "$SHIP_URL/shipments/$T3"; echo
curl -s "$TRACK_URL/tracking/$T3"; echo
