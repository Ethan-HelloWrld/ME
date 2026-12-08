#!/bin/bash
# Plan a route for one sorted parcel and read the map payload.
# Usage: bash DEE-Go/scripts/test-routing.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="route.${STAMP}@deego.test"
TODAY="$(date +%Y-%m-%d)"

http POST "$ROUTE_URL/routes" "{
  \"courierId\": 7,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": []
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL empty route expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS empty route is rejected"

http GET "$ROUTE_URL/routes/999999999/map"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL missing route expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS missing route is 404"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Route Tester\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Route Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

http POST "$WH_URL/warehouse" "{
  \"code\": \"WH-ROUTE-$STAMP\",
  \"name\": \"Route Dock\",
  \"address\": \"12 Warehouse Rd\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL open warehouse HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
WH_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"customerUserId\": $USER_ID,
  \"externalOrderNo\": \"ROUTE-$STAMP\",
  \"senderName\": \"Route Co\",
  \"senderPhone\": \"555-0100\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ben Buyer\",
  \"recipientPhone\": \"555-0199\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.0
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create shipment HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"

http POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\":\"$TRACKING\",\"warehouseId\":$WH_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL arrive HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$WH_URL/warehouse/sorts" "{\"trackingNo\":\"$TRACKING\",\"warehouseId\":$WH_ID,\"routeCode\":\"R-EAST\",\"waveCode\":\"AM\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL sort HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

http POST "$ROUTE_URL/routes" "{
  \"courierId\": 7,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$TRACKING\", \"$TRACKING\"]
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL duplicate stop expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS duplicate stop is rejected"

http POST "$ROUTE_URL/routes" "{
  \"courierId\": 7,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$TRACKING\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create route HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ROUTE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http GET "$ROUTE_URL/routes/$ROUTE_ID/map"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
stops = body.get("stops") or []
ok = (
    body.get("status") == "PLANNED"
    and body.get("polyline")
    and len(stops) == 1
    and stops[0].get("sequenceNo") == 1
    and stops[0].get("trackingNo") == sys.argv[1]
    and stops[0].get("stopStatus") == "PENDING"
)
sys.exit(0 if ok else 1)
' "$TRACKING"; then
  echo "FAIL map payload $HTTP_BODY"
  exit 1
fi
echo "PASS route $ROUTE_ID map has $TRACKING"
