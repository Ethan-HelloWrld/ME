#!/bin/bash
# Create a warehouse, arrive a parcel, sort it onto a route, and check shipment status.
# Usage: bash DEE-Go/scripts/test-warehouse.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="wh.${STAMP}@deego.test"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Warehouse Tester\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Warehouse Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

http POST "$WH_URL/warehouse" "{
  \"code\": \"WH-$STAMP\",
  \"name\": \"Test Dock $STAMP\",
  \"address\": \"12 Warehouse Rd\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL open warehouse HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
WH_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
echo "PASS warehouse id=$WH_ID"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"customerUserId\": $USER_ID,
  \"externalOrderNo\": \"WH-$STAMP\",
  \"senderName\": \"Warehouse Co\",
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

http GET "$WH_URL/warehouse/parcels/NO-SUCH-PARCEL"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown parcel expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS unknown parcel is 404"

http POST "$WH_URL/warehouse/sorts" "{\"trackingNo\":\"$TRACKING\",\"warehouseId\":$WH_ID,\"routeCode\":\"R-EAST\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL sort before arrival expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS sort before arrival is rejected"

http POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\":\"$TRACKING\",\"warehouseId\":$WH_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL arrive HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$TRACKING"
STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$STATUS" != "AT_WAREHOUSE" ]; then
  echo "FAIL after arrive expected AT_WAREHOUSE got $STATUS"
  exit 1
fi
echo "PASS arrive -> shipment AT_WAREHOUSE"

http GET "$WH_URL/warehouse/backlog?warehouseId=$WH_ID"
WAITING="$(printf '%s' "$HTTP_BODY" | json_get waiting)"
if [ "$WAITING" -lt 1 ]; then
  echo "FAIL backlog expected at least 1 waiting got $HTTP_BODY"
  exit 1
fi
echo "PASS backlog has a waiting parcel"

http POST "$WH_URL/warehouse/sorts" "{\"trackingNo\":\"$TRACKING\",\"warehouseId\":$WH_ID,\"routeCode\":\"R-EAST\",\"waveCode\":\"AM\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL sort HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$TRACKING"
STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$STATUS" != "SORTED" ]; then
  echo "FAIL after sort expected SORTED got $STATUS"
  exit 1
fi
ROUTE="$(curl -sS "$WH_URL/warehouse/parcels/$TRACKING" | python3 -c 'import json,sys; print(json.load(sys.stdin)["routeCode"])')"
if [ "$ROUTE" != "R-EAST" ]; then
  echo "FAIL route expected R-EAST got $ROUTE"
  exit 1
fi
echo "PASS sort -> shipment SORTED on R-EAST"

http POST "$WH_URL/warehouse/sorts" "{\"trackingNo\":\"$TRACKING\",\"warehouseId\":$WH_ID,\"routeCode\":\"R-EAST\"}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL second sort expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS second sort is rejected"
