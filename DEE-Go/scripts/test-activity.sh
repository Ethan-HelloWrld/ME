#!/bin/bash
# An owner can read the actions on their organization. A person outside the team cannot.
# Usage: bash DEE-Go/scripts/test-activity.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
TODAY="$(date +%Y-%m-%d)"
YESTERDAY="$(python3 -c 'import datetime; print((datetime.date.today()-datetime.timedelta(days=1)).isoformat())')"
EMAIL="activity.${STAMP}@deego.test"
OUTSIDER="outsider.${STAMP}@deego.test"

auth() {
  local method="$1" url="$2" token="$3"
  local tmp status=0 body="${4:-}"
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  if [ -n "$body" ]; then
    HTTP_CODE="$(curl -sS --max-time 15 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H "Authorization: Bearer $token" \
      -H 'Content-Type: application/json' \
      -d "$body")" || status=$?
  else
    HTTP_CODE="$(curl -sS --max-time 15 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H "Authorization: Bearer $token")" || status=$?
  fi
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}

act() {
  local method="$1" url="$2" body="$3"
  local tmp status=0
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  HTTP_CODE="$(curl -sS --max-time 15 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
    -H 'Content-Type: application/json' \
    -H "X-Deego-Organization-Id: $ORG_ID" \
    -H "X-Deego-Branch-Id: $BRANCH_ID" \
    -H "X-Deego-Team-Role: OWNER" \
    -H "X-Deego-User-Id: $USER_ID" \
    -d "$body")" || status=$?
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Activity Owner $STAMP\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Activity Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
BRANCH_ID="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

http POST "$USER_URL/auth/login" "{\"email\":\"$EMAIL\",\"password\":\"secret12\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL login HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
REFRESH="$(printf '%s' "$HTTP_BODY" | json_get refreshToken)"

http GET "$USER_URL/auth/activity"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL missing login expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the log requires a login"

auth GET "$USER_URL/auth/activity" "$ACCESS"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL missing day expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the log requires a day"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$OUTSIDER\",
  \"password\": \"secret12\",
  \"fullName\": \"No Team $STAMP\",
  \"role\": \"CUSTOMER\"
}"
http POST "$USER_URL/auth/login" "{\"email\":\"$OUTSIDER\",\"password\":\"secret12\"}"
OUTSIDE_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
auth GET "$USER_URL/auth/activity?day=$TODAY" "$OUTSIDE_ACCESS"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL outsider expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS someone outside the team cannot read the log"

http POST "$USER_URL/auth/activity" "{}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL empty activity expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
HTTP_CODE="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -X POST "$GATEWAY_URL/api/auth/activity" \
  -H 'Content-Type: application/json' -d '{"action":"LOGIN","targetType":"ACCOUNT"}')"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL gateway activity write expected 403 got $HTTP_CODE"
  exit 1
fi
echo "PASS a public call cannot write the log"

act POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"branchId\": $BRANCH_ID,
  \"senderName\": \"Activity Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ada Log\",
  \"recipientPhone\": \"555-0177\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.0
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL book HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"

act POST "$FLEET_URL/fleet/couriers" "{\"userId\":$USER_ID,\"employeeNo\":\"ACT-$STAMP\"}"
COURIER="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-ACT-$STAMP\",\"capacity\":10}"
VEHICLE="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER,\"vehicleId\":$VEHICLE}"
act POST "$ROUTE_URL/routes" "{\"courierId\":$COURIER,\"serviceDate\":\"$TODAY\",\"trackingNos\":[\"$TRACKING\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

act POST "$TRACK_URL/tracking/events" "{
  \"trackingNo\": \"$TRACKING\",
  \"eventType\": \"FAILED\",
  \"actorType\": \"COURIER\",
  \"actorId\": 1,
  \"failureReason\": \"NOBODY_HOME\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL scan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

act POST "$WH_URL/warehouse" "{\"code\":\"WH-ACT-$STAMP\",\"name\":\"Activity Dock\",\"address\":\"1 Dock St\"}"
WH_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
act POST "$WH_URL/warehouse/arrivals" "{\"trackingNo\":\"ACT-$STAMP\",\"warehouseId\":$WH_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL arrive HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

act POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER,\"reason\":\"TRAFFIC\",\"detail\":\"log\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
DELAY="$(printf '%s' "$HTTP_BODY" | json_get id)"
act POST "$AI_URL/plans" "{\"incidentId\":$DELAY,\"reason\":\"TRAFFIC\",\"trackingNos\":[\"$TRACKING\",\"ACT-$STAMP\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
act POST "$FLEET_URL/fleet/delays/$DELAY/clear" "{}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL clear HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi

load_log() {
  auth GET "$USER_URL/auth/activity?day=$1" "$ACCESS"
}

load_log "$TODAY"
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; body=json.load(sys.stdin); sys.exit(0 if any(r.get("action")=="LOGIN" for r in body) else 1)'; then
  load_log "$YESTERDAY"
fi
LOG="$(mktemp)"
printf '%s' "$HTTP_BODY" > "$LOG"
if ! python3 - "$LOG" "$USER_ID" "$TRACKING" <<'PY'
import json, sys
path, user_id, tracking = sys.argv[1:]
rows = json.load(open(path))
wanted = {
    "LOGIN": None,
    "BOOK_SHIPMENT": tracking,
    "CREATE_ROUTE": None,
    "SCAN": tracking,
    "OPEN_DOCK": None,
    "ARRIVE": None,
    "REPORT_DELAY": None,
    "CLEAR_DELAY": None,
    "CREATE_PLAN": None,
}
for action, target in wanted.items():
    found = [row for row in rows if row.get("action") == action and (target is None or row.get("targetId") == target)]
    if not found:
        print("missing", action, target)
        sys.exit(1)
login = next(row for row in rows if row.get("action") == "LOGIN")
if str(login.get("actorUserId")) != user_id or login.get("detail") != "Signed in":
    print("login row", login)
    sys.exit(1)
scan = next(row for row in rows if row.get("action") == "SCAN" and row.get("targetId") == tracking)
if "NOBODY_HOME" not in (scan.get("detail") or ""):
    print("scan detail", scan)
    sys.exit(1)
if any(row.get("action") == "STATUS_CHANGE" and row.get("targetId") == tracking for row in rows):
    print("status change was logged beside the scan")
    sys.exit(1)
if any("secret12" in json.dumps(row) for row in rows):
    print("a secret was stored")
    sys.exit(1)
PY
then
  echo "FAIL activity log $HTTP_BODY"
  rm -f "$LOG"
  exit 1
fi
rm -f "$LOG"
echo "PASS the owner can read who did what"

auth POST "$USER_URL/auth/logout" "$ACCESS" "{\"refreshToken\":\"$REFRESH\"}"
if [ "$HTTP_CODE" != "204" ]; then
  echo "FAIL logout HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$USER_URL/auth/login" "{\"email\":\"$EMAIL\",\"password\":\"secret12\"}"
ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
load_log "$TODAY"
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; body=json.load(sys.stdin); sys.exit(0 if any(r.get("action")=="LOGOUT" for r in body) else 1)'; then
  load_log "$YESTERDAY"
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; body=json.load(sys.stdin); sys.exit(0 if any(r.get("action")=="LOGOUT" and r.get("detail")=="Signed out" for r in body) else 1)'; then
  echo "FAIL logout row $HTTP_BODY"
  exit 1
fi
echo "PASS signing out is recorded"

echo "ACTIVITY CHECKS PASSED"
