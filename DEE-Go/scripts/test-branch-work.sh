#!/bin/bash
# Warehouse work and delays follow the branch.
# The owner can read every branch and can change only main.
# A courier's delay is stored on that courier's branch.
# Usage: bash DEE-Go/scripts/test-branch-work.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"

auth() {
  local method="$1" url="$2" token="$3" body="${4:-}"
  local tmp status=0
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  if [ -n "$body" ]; then
    HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H "Authorization: Bearer $token" \
      -H 'Content-Type: application/json' \
      -d "$body")" || status=$?
  else
    HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H "Authorization: Bearer $token")" || status=$?
  fi
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"work.owner.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Work Owner\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Work Co ${STAMP}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OWNER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
OWNER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
MAIN="$(printf '%s' "$HTTP_BODY" | json_get branchId)"

auth POST "$GATEWAY_URL/api/auth/branches" "$OWNER" "{
  \"name\": \"North\",
  \"managerEmail\": \"work.north.${STAMP}@deego.test\",
  \"managerName\": \"North Manager\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create branch HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"

http POST "$WH_URL/warehouse" "{
  \"code\": \"WH-N-$STAMP\",
  \"name\": \"North Dock\",
  \"address\": \"1 North St\",
  \"organizationId\": $ORG_ID,
  \"branchId\": $NORTH
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plant warehouse HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH_WH="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$NORTH" ]; then
  echo "FAIL planted warehouse branch $HTTP_BODY"
  exit 1
fi
echo "PASS a direct warehouse can name the delivering branch"

auth GET "$GATEWAY_URL/api/warehouse?branchId=$NORTH" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner warehouse list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if any(row.get("id") == int(sys.argv[1]) for row in rows) else 1)
' "$NORTH_WH"; then
  echo "FAIL owner warehouse list $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can list a dock on another branch"

auth POST "$GATEWAY_URL/api/warehouse" "$OWNER" "{
  \"code\": \"WH-BLOCK-$STAMP\",
  \"name\": \"Blocked Dock\",
  \"address\": \"1 North St\",
  \"branchId\": $NORTH
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL open dock on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot open a dock on another branch"

auth POST "$GATEWAY_URL/api/warehouse" "$OWNER" "{
  \"code\": \"WH-M-$STAMP\",
  \"name\": \"Main Dock\",
  \"address\": \"1 Main St\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL open main dock HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$MAIN" ]; then
  echo "FAIL main dock branch $HTTP_BODY"
  exit 1
fi
echo "PASS a dock with no branch is stored on main"

auth POST "$GATEWAY_URL/api/warehouse/arrivals" "$OWNER" "{
  \"trackingNo\": \"DG-NORTH-$STAMP\",
  \"warehouseId\": $NORTH_WH
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL arrive on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot arrive a parcel at another branch"

http POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\": \"DG-NORTH-$STAMP\", \"warehouseId\": $NORTH_WH}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL direct arrive HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$GATEWAY_URL/api/warehouse/parcels/DG-NORTH-$STAMP" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner parcel read HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can read a parcel at another branch"

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"work.other.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Other Owner\",
  \"role\": \"COURIER\",
  \"organizationName\": \"Other Work ${STAMP}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL other register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
OTHER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"
auth GET "$GATEWAY_URL/api/warehouse/parcels/DG-NORTH-$STAMP" "$OTHER"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other parcel read expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS another organization cannot read this dock"

http POST "$FLEET_URL/fleet/couriers" "{
  \"userId\": $OTHER_ID,
  \"organizationId\": $ORG_ID,
  \"branchId\": $NORTH,
  \"employeeNo\": \"N-$STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plant courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH_COURIER="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\": \"DEE-N-$STAMP\", \"capacity\": 10}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL vehicle HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
VEHICLE="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/shifts" "{\"courierId\": $NORTH_COURIER, \"vehicleId\": $VEHICLE}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL shift HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$FLEET_URL/fleet/delays" "{\"courierId\": $NORTH_COURIER, \"reason\": \"TRAFFIC\", \"detail\": \"north\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plant delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
DELAY="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$NORTH" ]; then
  echo "FAIL delay branch $HTTP_BODY"
  exit 1
fi
echo "PASS a delay takes the courier's branch"

auth GET "$GATEWAY_URL/api/fleet/delays/$DELAY" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner delay read HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$GATEWAY_URL/api/fleet/delays?branchId=$NORTH" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner delay list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if any(row.get("id") == int(sys.argv[1]) for row in rows) else 1)
' "$DELAY"; then
  echo "FAIL owner delay list $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can read a delay on another branch"

auth POST "$GATEWAY_URL/api/fleet/delays/$DELAY/clear" "$OWNER"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL owner clear on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot clear a delay on another branch"

auth POST "$GATEWAY_URL/api/fleet/couriers" "$OWNER" "{\"userId\": $OWNER_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL main courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
MAIN_COURIER="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\": \"DEE-M-$STAMP\", \"capacity\": 10}"
MAIN_VEHICLE="$(printf '%s' "$HTTP_BODY" | json_get id)"
auth POST "$GATEWAY_URL/api/fleet/shifts" "$OWNER" "{\"courierId\": $MAIN_COURIER, \"vehicleId\": $MAIN_VEHICLE}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL main shift HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth POST "$GATEWAY_URL/api/fleet/delays" "$OWNER" "{\"courierId\": $MAIN_COURIER, \"reason\": \"OTHER\", \"detail\": \"main\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL main delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
MAIN_DELAY="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$MAIN" ]; then
  echo "FAIL main delay branch $HTTP_BODY"
  exit 1
fi
auth POST "$GATEWAY_URL/api/fleet/delays/$MAIN_DELAY/clear" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL clear main delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can report and clear a delay on main"

echo "BRANCH WORK CHECKS PASSED"
