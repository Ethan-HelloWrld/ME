#!/bin/bash
# A tracking scan stores an in-app notification for that parcel.
# Usage: bash DEE-Go/scripts/test-notification.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="note.${STAMP}@deego.test"

http POST "$NOTIFY_URL/notifications" "{
  \"channel\": \"PIGEON\",
  \"target\": \"nobody\",
  \"payloadJson\": \"{}\"
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad channel expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS bad channel is rejected"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Note Tester\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Note Co $STAMP\"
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
  \"externalOrderNo\": \"NOTE-$STAMP\",
  \"senderName\": \"Note Co\",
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

http POST "$TRACK_URL/tracking/events" "{\"trackingNo\":\"$TRACKING\",\"eventType\":\"ARRIVED\",\"actorType\":\"WAREHOUSE\",\"actorId\":1}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL scan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

MATCH=no
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  http GET "$NOTIFY_URL/notifications?target=$TRACKING"
  MATCH="$(printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
hit = [r for r in rows if r.get("templateKey") == "SCAN_ARRIVED" and r.get("channel") == "WS" and r.get("status") == "SENT"]
print("yes" if hit else "no")
')"
  if [ "$MATCH" = "yes" ]; then
    break
  fi
  sleep 1
done
if [ "$MATCH" != "yes" ]; then
  echo "FAIL expected a SENT WS SCAN_ARRIVED message got $HTTP_BODY"
  exit 1
fi
echo "PASS scan stored a SENT in-app notification"

http POST "$NOTIFY_URL/notifications" "{
  \"channel\": \"EMAIL\",
  \"target\": \"$EMAIL\",
  \"templateKey\": \"PARCEL_UPDATE\",
  \"payloadJson\": \"{\\\"trackingNo\\\":\\\"$TRACKING\\\"}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL email notification HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
EMAIL_STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$EMAIL_STATUS" != "SENT" ] && [ "$EMAIL_STATUS" != "FAILED" ]; then
  echo "FAIL email status expected SENT or FAILED got $HTTP_BODY"
  exit 1
fi
echo "PASS customer email is $EMAIL_STATUS"
