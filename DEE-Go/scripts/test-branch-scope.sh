#!/bin/bash
# The owner can read every branch and can write only on their own, which is main.
# A parcel planted directly on another branch is readable and not writable.
# Usage: bash DEE-Go/scripts/test-branch-scope.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
DAY="$(date +%F)"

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
  \"email\": \"branch.owner.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Branch Owner\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Branch Co ${STAMP}\"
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
  \"managerEmail\": \"branch.north.${STAMP}@deego.test\",
  \"managerName\": \"North Manager\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create branch HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"branchId\": $NORTH,
  \"senderName\": \"Branch Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"North Buyer\",
  \"recipientPhone\": \"555-0101\",
  \"recipientAddress\": \"1 North St\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plant shipment HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH_TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$NORTH" ]; then
  echo "FAIL planted shipment branch $HTTP_BODY"
  exit 1
fi
echo "PASS a direct booking can name the delivering branch"

auth GET "$GATEWAY_URL/api/shipments/$NORTH_TRACKING" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner read HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$NORTH" ]; then
  echo "FAIL owner read branch $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can read another branch"

auth GET "$GATEWAY_URL/api/shipments?branchId=$NORTH" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if any(row.get("trackingNo") == sys.argv[1] for row in rows) else 1)
' "$NORTH_TRACKING"; then
  echo "FAIL owner list missing the north parcel $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can list another branch"

auth POST "$GATEWAY_URL/api/shipments/$NORTH_TRACKING/cancel" "$OWNER"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL owner cancel on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot change another branch"

auth POST "$GATEWAY_URL/api/shipments" "$OWNER" "{
  \"organizationId\": $ORG_ID,
  \"branchId\": $NORTH,
  \"senderName\": \"Branch Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Blocked\",
  \"recipientPhone\": \"555-0102\",
  \"recipientAddress\": \"1 North St\"
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL book on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot book on another branch"

auth POST "$GATEWAY_URL/api/shipments" "$OWNER" "{
  \"organizationId\": 1,
  \"senderName\": \"Branch Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Main Buyer\",
  \"recipientPhone\": \"555-0103\",
  \"recipientAddress\": \"1 Main St\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL book on main HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$MAIN" ]; then
  echo "FAIL main booking branch $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get organizationId)" != "$ORG_ID" ]; then
  echo "FAIL main booking organization $HTTP_BODY"
  exit 1
fi
echo "PASS a booking with no branch is stored on main"

auth POST "$GATEWAY_URL/api/routes" "$OWNER" "{
  \"courierId\": 1,
  \"serviceDate\": \"$DAY\",
  \"trackingNos\": [\"$NORTH_TRACKING\"],
  \"branchId\": $NORTH
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL route on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot open a route on another branch"

auth POST "$GATEWAY_URL/api/routes" "$OWNER" "{
  \"courierId\": 1,
  \"serviceDate\": \"$DAY\",
  \"trackingNos\": [\"$NORTH_TRACKING\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route on main HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$MAIN" ]; then
  echo "FAIL main route branch $HTTP_BODY"
  exit 1
fi
echo "PASS a route with no branch is stored on main"

auth POST "$GATEWAY_URL/api/fleet/couriers" "$OWNER" "{
  \"userId\": $OWNER_ID,
  \"branchId\": $NORTH
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL courier on north expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner cannot open a courier on another branch"

auth POST "$GATEWAY_URL/api/fleet/couriers" "$OWNER" "{\"userId\": $OWNER_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL courier on main HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get branchId)" != "$MAIN" ]; then
  echo "FAIL main courier branch $HTTP_BODY"
  exit 1
fi
echo "PASS a courier with no branch is stored on main"

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"branch.other.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Other Owner\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Other Co ${STAMP}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL other register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
OTHER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

auth GET "$GATEWAY_URL/api/shipments/$NORTH_TRACKING" "$OTHER"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other organization read expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$GATEWAY_URL/api/shipments?branchId=$NORTH" "$OTHER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL other list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin)==[] else 1)'; then
  echo "FAIL other organization saw this branch $HTTP_BODY"
  exit 1
fi
echo "PASS another organization cannot read these parcels"

http POST "$FLEET_URL/fleet/couriers" "{
  \"userId\": $OTHER_ID,
  \"organizationId\": $ORG_ID,
  \"branchId\": $NORTH
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plant courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$GATEWAY_URL/api/fleet/couriers?branchId=$NORTH" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL owner courier list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if any(row.get("userId") == int(sys.argv[1]) and row.get("branchId") == int(sys.argv[2]) for row in rows) else 1)
' "$OTHER_ID" "$NORTH"; then
  echo "FAIL owner courier list $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can list couriers on another branch"

echo "BRANCH SCOPE CHECKS PASSED"
