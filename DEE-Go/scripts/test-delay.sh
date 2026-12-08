#!/bin/bash
# Report a breakdown on an open shift, then clear it and report traffic.
# Usage: bash DEE-Go/scripts/test-delay.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="delay.${STAMP}@deego.test"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Delay Tester\",
  \"role\": \"COURIER\",
  \"organizationName\": \"Delay Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$USER_ID,\"employeeNo\":\"D-$STAMP\",\"phone\":\"555-0199\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
COURIER_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-D-$STAMP\",\"capacity\":20}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create vehicle HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
VEHICLE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"BREAKDOWN\",\"detail\":\"before the shift\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL delay before shift expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS delay before a shift is rejected"

http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER_ID,\"vehicleId\":$VEHICLE_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL start shift HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"RAIN\",\"detail\":\"not a reason\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad reason expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS unknown reason is rejected"

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"BREAKDOWN\",\"detail\":\"flat tire\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL report breakdown HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
DELAY_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("reason") == "BREAKDOWN" and body.get("vehicleStatus") == "BROKEN" and body.get("clearedAt") is None
sys.exit(0 if ok else 1)
'; then
  echo "FAIL breakdown body $HTTP_BODY"
  exit 1
fi
echo "PASS breakdown $DELAY_ID marks the vehicle BROKEN"

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"TRAFFIC\",\"detail\":\"again\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL repeat delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
AGAIN="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$AGAIN" != "$DELAY_ID" ]; then
  echo "FAIL open delay expected id $DELAY_ID got $AGAIN"
  exit 1
fi
echo "PASS a second report returns the open incident"

http GET "$FLEET_URL/fleet/delays/$DELAY_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL get delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$FLEET_URL/fleet/delays?vehicleId=$VEHICLE_ID"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if any(row.get("id") == int(sys.argv[1]) for row in rows) else 1)
' "$DELAY_ID"; then
  echo "FAIL delay list $HTTP_BODY"
  exit 1
fi
echo "PASS delay is listed for the vehicle"

http POST "$FLEET_URL/fleet/delays/$DELAY_ID/clear"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL clear delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("clearedAt") and body.get("vehicleStatus") == "IN_USE"
sys.exit(0 if ok else 1)
'; then
  echo "FAIL clear body $HTTP_BODY"
  exit 1
fi
echo "PASS breakdown is cleared and the vehicle is IN_USE"

http POST "$FLEET_URL/fleet/delays/$DELAY_ID/clear"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second clear HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS clearing again returns the same incident"

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"TRAFFIC\",\"detail\":\"jam on the ring road\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL traffic HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRAFFIC_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$TRAFFIC_ID" = "$DELAY_ID" ]; then
  echo "FAIL traffic reused the cleared incident $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("reason") == "TRAFFIC" and body.get("vehicleStatus") == "IN_USE" and body.get("clearedAt") is None
sys.exit(0 if ok else 1)
'; then
  echo "FAIL traffic body $HTTP_BODY"
  exit 1
fi
echo "PASS traffic $TRAFFIC_ID leaves the vehicle IN_USE"

http GET "$FLEET_URL/fleet/delays/999999999"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown delay expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS unknown delay is rejected"
