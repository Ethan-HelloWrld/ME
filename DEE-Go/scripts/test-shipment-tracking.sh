#!/bin/bash
# Create one parcel, scan it, and check shipment status follows the scan.
# Usage: bash DEE-Go/scripts/test-shipment-tracking.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="parcel.${STAMP}@deego.test"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Parcel Tester\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Parcel Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"customerUserId\": $USER_ID,
  \"externalOrderNo\": \"TEST-$STAMP\",
  \"senderName\": \"Parcel Co\",
  \"senderPhone\": \"555-0100\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ben Buyer\",
  \"recipientPhone\": \"555-0199\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.5,
  \"notes\": \"Script check parcel\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create shipment HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$STATUS" != "CREATED" ]; then
  echo "FAIL new shipment status expected CREATED got $STATUS"
  exit 1
fi
echo "PASS create $TRACKING status=CREATED"

http GET "$SHIP_URL/shipments/DOES-NOT-EXIST"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL missing shipment expected 404 got $HTTP_CODE"
  exit 1
fi
echo "PASS missing shipment is 404"

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$TRACKING\",\"eventType\":\"NOPE\",\"actorType\":\"SYSTEM\",\"actorId\":1}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad event expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS bad event type is rejected"

scan() {
  local event="$1" expect="$2"
  http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$TRACKING\",\"eventType\":\"$event\",\"actorType\":\"WAREHOUSE\",\"actorId\":1}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL scan $event HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  http GET "$SHIP_URL/shipments/$TRACKING"
  local status
  status="$(printf '%s' "$HTTP_BODY" | json_get status)"
  if [ "$status" != "$expect" ]; then
    echo "FAIL after $event expected shipment $expect got $status"
    exit 1
  fi
  echo "PASS scan $event -> shipment $expect"
}

scan ARRIVED AT_WAREHOUSE
scan SORTED SORTED
scan OUT_FOR_DELIVERY OUT_FOR_DELIVERY
scan DELIVERED DELIVERED

http GET "$TRACK_URL/tracking/$TRACKING"
COUNT="$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')"
if [ "$COUNT" != "4" ]; then
  echo "FAIL history expected 4 events got $COUNT $HTTP_BODY"
  exit 1
fi
echo "PASS history has 4 events"
