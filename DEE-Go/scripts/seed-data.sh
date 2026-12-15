#!/bin/bash
# Load one organization with parcels in several states, a warehouse, a courier, and a route.
# Safe to run again: if SEED- orders already exist for this account, it stops.
# Usage: bash DEE-Go/scripts/seed-data.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

EMAIL="${SEED_EMAIL:-ops@deego.test}"
PASSWORD="${SEED_PASSWORD:-secret12}"
TODAY="$(date +%Y-%m-%d)"
PROMISED="${TODAY}T18:00:00"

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
}

require_up user-service "$USER_URL"
require_up shipment-service "$SHIP_URL"
require_up tracking-service "$TRACK_URL"
require_up warehouse-service "$WH_URL"
require_up fleet-service "$FLEET_URL"
require_up routing-service "$ROUTE_URL"
require_up analytics-service "$ANALYTICS_URL"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"$PASSWORD\",
  \"fullName\": \"Nadia Al-Mansoor\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"DEE-Go Deliveries\"
}"
if [ "$HTTP_CODE" = "409" ]; then
  http POST "$USER_URL/auth/login" "{\"email\": \"$EMAIL\", \"password\": \"$PASSWORD\"}"
fi
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL account HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"
BRANCH_ID="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
if [ -z "$ORG_ID" ] || [ -z "$BRANCH_ID" ] || [ "$BRANCH_ID" = "None" ]; then
  echo "FAIL account is missing an organization or branch $HTTP_BODY"
  exit 1
fi

http GET "$SHIP_URL/shipments?branchId=$BRANCH_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL list shipments HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if any(str(row.get("externalOrderNo") or "").startswith("SEED-") for row in rows) else 1)
'; then
  echo "Test data is already loaded for $EMAIL on branch $BRANCH_ID."
  echo "Sign in at the gateway with $EMAIL / $PASSWORD"
  exit 0
fi

http POST "$WH_URL/warehouse" '{
  "code": "WH-SEED",
  "name": "Central Dock",
  "address": "19 Pinecrest Industrial Pkwy",
  "lat": 31.2304,
  "lng": 121.4737
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL warehouse HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
WH_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

book() {
  local order="$1" recipient="$2" phone="$3" address="$4" weight="$5" notes="$6" extra="$7"
  http POST "$SHIP_URL/shipments" "{
    \"organizationId\": $ORG_ID,
    \"branchId\": $BRANCH_ID,
    \"customerUserId\": $USER_ID,
    \"externalOrderNo\": \"$order\",
    \"senderName\": \"DEE-Go Deliveries\",
    \"senderPhone\": \"555-0100\",
    \"senderAddress\": \"19 Pinecrest Industrial Pkwy\",
    \"recipientName\": \"$recipient\",
    \"recipientPhone\": \"$phone\",
    \"recipientAddress\": \"$address\",
    \"warehouseId\": $WH_ID,
    \"weightKg\": $weight,
    \"notes\": \"$notes\",
    \"promisedEnd\": \"$PROMISED\"
    $extra
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL book $order HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  printf '%s' "$HTTP_BODY" | json_get trackingNo
}

scan() {
  local tracking="$1" event="$2" extra="${3:-}"
  http POST "$TRACK_URL/tracking/events" "{
    \"trackingNo\": \"$tracking\",
    \"eventType\": \"$event\",
    \"actorType\": \"COURIER\",
    \"actorId\": $USER_ID
    $extra
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL scan $event $tracking HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

arrive() {
  local tracking="$1"
  http POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\":\"$tracking\",\"warehouseId\":$WH_ID}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL arrive $tracking HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

sort_parcel() {
  local tracking="$1"
  http POST "$WH_URL/warehouse/sorts" "{\"trackingNo\":\"$tracking\",\"warehouseId\":$WH_ID,\"routeCode\":\"R-EAST\",\"waveCode\":\"AM\"}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL sort $tracking HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

CREATED="$(book SEED-1001 "Ben Buyer" "555-0199" "88 Market St" 2.5 "Box of candles, keep upright" "")"
HELD="$(book SEED-1002 "Noor Hassan" "555-0177" "19 Garden Court" 0.8 "Loose tea tins" ", \"pickup\": \"HELD\", \"holdReason\": \"NOT_AT_BRANCH\"")"
AT_DOCK="$(book SEED-1003 "Chen Li" "555-0144" "4 River Lane" 1.2 "Paperback books" "")"
SORTED="$(book SEED-1004 "Sally Morales" "555-0160" "450 River Rd" 3.0 "Scented soy candles" "")"
OUT="$(book SEED-1005 "Kira Patel" "555-0188" "12 Harbor View" 1.5 "Clinic supplies" "")"
DONE="$(book SEED-1006 "Omar Hassan" "555-0133" "118 Oakridge Ave" 2.1 "Dental trays" "")"
FAILED="$(book SEED-1007 "Nadia Karim" "555-0111" "77 South Industrial" 4.0 "Spare parts" "")"

arrive "$AT_DOCK"
arrive "$SORTED"
sort_parcel "$SORTED"
arrive "$OUT"
sort_parcel "$OUT"
scan "$OUT" OUT_FOR_DELIVERY
arrive "$DONE"
sort_parcel "$DONE"
scan "$DONE" OUT_FOR_DELIVERY
scan "$DONE" DELIVERED
arrive "$FAILED"
sort_parcel "$FAILED"
scan "$FAILED" OUT_FOR_DELIVERY
scan "$FAILED" FAILED ", \"failureReason\": \"NOBODY_HOME\""

http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$USER_ID,\"employeeNo\":\"C-SEED\",\"phone\":\"555-0142\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
COURIER_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/vehicles" '{"plateNo":"DEE-SEED","capacity":20}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL vehicle HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
VEHICLE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER_ID,\"vehicleId\":$VEHICLE_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL shift HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$FLEET_URL/fleet/couriers/$COURIER_ID/location" '{"lng":121.4837,"lat":31.2384}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL location HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$ROUTE_URL/routes" "{
  \"courierId\": $COURIER_ID,
  \"organizationId\": $ORG_ID,
  \"branchId\": $BRANCH_ID,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$SORTED\", \"$OUT\", \"$DONE\", \"$FAILED\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ROUTE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$ANALYTICS_URL/analytics/days" "{
  \"day\": \"$TODAY\",
  \"delivery\": {\"delivered\": 1, \"onTime\": 1, \"late\": 0, \"failed\": 1},
  \"fleet\": {\"activeCouriers\": 1, \"stopsCompleted\": 1, \"incidents\": 0},
  \"warehouse\": {\"arrived\": 5, \"sorted\": 4, \"backlogPeak\": 1}
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL day report HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

echo "Loaded test data for branch $BRANCH_ID."
echo "Sign in with $EMAIL / $PASSWORD"
echo "CREATED   $CREATED"
echo "HELD      $HELD"
echo "AT DOCK   $AT_DOCK"
echo "SORTED    $SORTED"
echo "OUT       $OUT"
echo "DELIVERED $DONE"
echo "FAILED    $FAILED"
echo "Courier $COURIER_ID on route $ROUTE_ID"
