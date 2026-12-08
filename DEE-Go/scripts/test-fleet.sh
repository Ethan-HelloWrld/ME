#!/bin/bash
# Register a courier and vehicle, start a shift, and store a live position.
# Usage: bash DEE-Go/scripts/test-fleet.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="fleet.${STAMP}@deego.test"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Fleet Tester\",
  \"role\": \"COURIER\",
  \"organizationName\": \"Fleet Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$USER_ID,\"employeeNo\":\"C-$STAMP\",\"phone\":\"555-0142\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
COURIER_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$USER_ID,\"employeeNo\":\"C-$STAMP\",\"phone\":\"555-0142\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL repeat courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
AGAIN="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$AGAIN" != "$COURIER_ID" ]; then
  echo "FAIL repeat courier expected id $COURIER_ID got $AGAIN"
  exit 1
fi
echo "PASS courier $COURIER_ID"

http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-$STAMP\",\"capacity\":20}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create vehicle HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
VEHICLE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
echo "PASS vehicle $VEHICLE_ID"

http POST "$FLEET_URL/fleet/couriers/$COURIER_ID/location" '{"lng":121.4837,"lat":31.2384}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL location before shift expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS location before a shift is rejected"

http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER_ID,\"vehicleId\":$VEHICLE_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL start shift HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS shift started"

http POST "$FLEET_URL/fleet/couriers/$COURIER_ID/location" '{"lng":121.4837,"lat":31.2384}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL save location HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$FLEET_URL/fleet/couriers/$COURIER_ID/location"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = abs(float(body["lng"]) - 121.4837) < 0.0001 and abs(float(body["lat"]) - 31.2384) < 0.0001
sys.exit(0 if ok else 1)
'; then
  echo "FAIL location mismatch $HTTP_BODY"
  exit 1
fi
echo "PASS live position is stored"

http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-B-$STAMP\",\"capacity\":10}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second vehicle HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER_ID,\"vehicleId\":$OTHER_ID}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL second shift expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS second shift is rejected"
