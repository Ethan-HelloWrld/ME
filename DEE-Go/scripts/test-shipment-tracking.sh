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

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$TRACKING\",\"eventType\":\"ARRIVED\",\"actorType\":\"WAREHOUSE\",\"actorId\":1}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL scan after delivery expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$TRACK_URL/tracking/$TRACKING"
COUNT="$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')"
if [ "$COUNT" != "4" ]; then
  echo "FAIL closed shipment stored another scan. History: $HTTP_BODY"
  exit 1
fi
echo "PASS a delivered parcel rejects another scan"

http PATCH "$SHIP_URL/shipments/$TRACKING/status" '{"status":"CREATED"}'
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL reopen expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a delivered parcel rejects a status change"

http PATCH "$SHIP_URL/shipments/$TRACKING/status" '{"status":"DELIVERED"}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL same closed status HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS repeating DELIVERED returns the same row"

http POST "$SHIP_URL/shipments/$TRACKING/cancel"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL cancel delivered expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a delivered parcel cannot be cancelled"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"customerUserId\": $USER_ID,
  \"externalOrderNo\": \"CANCEL-$STAMP\",
  \"senderName\": \"Parcel Co\",
  \"senderPhone\": \"555-0100\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ben Buyer\",
  \"recipientPhone\": \"555-0199\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.0
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create parcel to cancel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
CANCEL_NO="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"

http PATCH "$SHIP_URL/shipments/$CANCEL_NO/status" '{"status":"NOPE"}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL unknown status expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown status is rejected"

http POST "$SHIP_URL/shipments/$CANCEL_NO/cancel"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL cancel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
CANCELLED="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$CANCELLED" != "CANCELLED" ]; then
  echo "FAIL cancel status expected CANCELLED got $CANCELLED"
  exit 1
fi
http POST "$SHIP_URL/shipments/$CANCEL_NO/cancel"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second cancel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CANCELLED" ]; then
  echo "FAIL second cancel changed the row $HTTP_BODY"
  exit 1
fi
echo "PASS cancel closes $CANCEL_NO and a second cancel returns it"

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$CANCEL_NO\",\"eventType\":\"ARRIVED\",\"actorType\":\"WAREHOUSE\",\"actorId\":1}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL scan after cancel expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$TRACK_URL/tracking/$CANCEL_NO"
COUNT="$(printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')"
if [ "$COUNT" != "0" ]; then
  echo "FAIL cancel stored a scan. History: $HTTP_BODY"
  exit 1
fi
echo "PASS a cancelled parcel rejects a scan"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"customerUserId\": $USER_ID,
  \"externalOrderNo\": \"FAIL-$STAMP\",
  \"senderName\": \"Parcel Co\",
  \"senderPhone\": \"555-0100\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ben Buyer\",
  \"recipientPhone\": \"555-0199\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.0
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create parcel to fail HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
FAILED_NO="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$FAILED_NO\",\"eventType\":\"FAILED\",\"actorType\":\"COURIER\",\"actorId\":1,\"failureReason\":\"NOBODY_HOME\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL fail scan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$FAILED_NO\",\"eventType\":\"RESCHEDULED\",\"actorType\":\"COURIER\",\"actorId\":1}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL reschedule after failure expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$SHIP_URL/shipments/$FAILED_NO"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "FAILED" ]; then
  echo "FAIL a failed parcel changed status $HTTP_BODY"
  exit 1
fi
echo "PASS a failed parcel stays failed"
