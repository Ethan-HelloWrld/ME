#!/bin/bash
# Reject a delay plan into a new set of stop orders, or take a manual order.
# Applying the chosen order marks the parcels delayed. Clearing the incident puts them back.
# Usage: bash DEE-Go/scripts/test-delay-outcome.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
TODAY="$(date +%Y-%m-%d)"
EMAIL="outcome.${STAMP}@deego.test"

book() {
  local label="$1"
  http POST "$SHIP_URL/shipments" "{
    \"organizationId\": $ORG_ID,
    \"customerUserId\": $USER_ID,
    \"externalOrderNo\": \"OUT-$label-$STAMP\",
    \"senderName\": \"Outcome Co\",
    \"senderPhone\": \"555-0100\",
    \"senderAddress\": \"12 Warehouse Rd\",
    \"recipientName\": \"Pat Parcel\",
    \"recipientPhone\": \"555-0199\",
    \"recipientAddress\": \"88 Market St\",
    \"weightKg\": 1.2
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL book $label HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  printf '%s' "$HTTP_BODY" | json_get trackingNo
}

status_of() {
  http GET "$SHIP_URL/shipments/$1"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL read $1 HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  printf '%s' "$HTTP_BODY" | json_get status
}

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Outcome Tester\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Outcome Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
USER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"

TRACK_A="$(book a)"
TRACK_B="$(book b)"
TRACK_C="$(book c)"
TRACK_D="$(book d)"

http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$USER_ID,\"employeeNo\":\"O-$STAMP\",\"phone\":\"555-0177\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create courier HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
COURIER_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-O-$STAMP\",\"capacity\":20}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create vehicle HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
VEHICLE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$COURIER_ID,\"vehicleId\":$VEHICLE_ID}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL start shift HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"BREAKDOWN\",\"detail\":\"outcome\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL report delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
INCIDENT_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http POST "$AI_URL/plans" "{
  \"incidentId\": $INCIDENT_ID,
  \"reason\": \"BREAKDOWN\",
  \"trackingNos\": [\"$TRACK_A\", \"$TRACK_B\", \"$TRACK_C\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL draft HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
PLAN_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"

http POST "$AI_URL/plans/$PLAN_ID/reject" "{\"decidedByUserId\":1}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL reject without a choice expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a rejection has to say whether another suggestion is wanted"

http POST "$AI_URL/plans/$PLAN_ID/reject" "{\"decidedByUserId\":1,\"anotherSuggestion\":true}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL another suggestion HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NEXT_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$NEXT_ID" = "$PLAN_ID" ]; then
  echo "FAIL another suggestion reused plan $PLAN_ID"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
original = [sys.argv[1], sys.argv[2], sys.argv[3]]
def order(items):
    return [item.get("trackingNo") for item in sorted(items, key=lambda item: item.get("rank") or 0)]
orders = [order(items) for items in (body.get("suggestions") or [])]
ok = (
    body.get("status") == "PENDING"
    and body.get("source") == "SUGGESTED"
    and len(orders) == 3
    and original not in orders
    and len({tuple(item) for item in orders}) == 3
)
sys.exit(0 if ok else 1)
' "$TRACK_A" "$TRACK_B" "$TRACK_C"; then
  echo "FAIL suggestion set $HTTP_BODY"
  exit 1
fi
echo "PASS rejection stored three other stop orders"

http POST "$AI_URL/plans" "{
  \"incidentId\": $INCIDENT_ID,
  \"reason\": \"BREAKDOWN\",
  \"manual\": true,
  \"trackingNos\": [\"$TRACK_C\", \"$TRACK_A\", \"$TRACK_B\"]
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL manual plan while suggestions are pending expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a manual order waits until the suggestion set is decided"

http POST "$AI_URL/plans/$NEXT_ID/approve" "{\"decidedByUserId\":1}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL approve without a choice expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a suggestion set has to name one order"

http POST "$AI_URL/plans/$NEXT_ID/approve" "{\"decidedByUserId\":1,\"suggestionIndex\":0}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL approve suggestion HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
chosen = [item.get("trackingNo") for item in (body.get("suggestions") or [[]])[0]]
ranked = [item.get("trackingNo") for item in (body.get("rankedParcels") or [])]
ok = body.get("status") == "APPROVED" and body.get("selectedSuggestion") == 0 and ranked == chosen
sys.exit(0 if ok else 1)
'; then
  echo "FAIL chosen order $HTTP_BODY"
  exit 1
fi
echo "PASS the chosen suggestion is the plan order"

http POST "$AI_URL/plans/$NEXT_ID/apply" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL apply HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
for tracking in "$TRACK_A" "$TRACK_B" "$TRACK_C"; do
  if [ "$(status_of "$tracking")" != "DELAYED" ]; then
    echo "FAIL $tracking expected DELAYED got $(status_of "$tracking")"
    exit 1
  fi
  http GET "$TRACK_URL/tracking/$tracking"
  if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if sum(1 for row in rows if row.get("eventType") == "DELAYED") == 1 else 1)
'; then
    echo "FAIL $tracking history $HTTP_BODY"
    exit 1
  fi
  http GET "$NOTIFY_URL/notifications?target=$tracking"
  if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "DELAY_APPROVED" and row.get("channel") == "WS"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
    echo "FAIL $tracking delay message $HTTP_BODY"
    exit 1
  fi
done
if [ "$(status_of "$TRACK_D")" != "CREATED" ]; then
  echo "FAIL a parcel left off the plan changed status"
  exit 1
fi
echo "PASS the new route marks its parcels delayed"

http POST "$FLEET_URL/fleet/delays/$INCIDENT_ID/clear"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL clear HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("clearedAt") and body.get("vehicleStatus") == "IN_USE" else 1)
'; then
  echo "FAIL clear body $HTTP_BODY"
  exit 1
fi
for tracking in "$TRACK_A" "$TRACK_B" "$TRACK_C"; do
  if [ "$(status_of "$tracking")" != "OUT_FOR_DELIVERY" ]; then
    echo "FAIL $tracking expected OUT_FOR_DELIVERY got $(status_of "$tracking")"
    exit 1
  fi
  http GET "$TRACK_URL/tracking/$tracking"
  if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
delayed = sum(1 for row in rows if row.get("eventType") == "DELAYED")
moving = sum(1 for row in rows if row.get("eventType") == "OUT_FOR_DELIVERY")
sys.exit(0 if delayed == 1 and moving == 1 else 1)
'; then
    echo "FAIL $tracking timeline $HTTP_BODY"
    exit 1
  fi
  http GET "$NOTIFY_URL/notifications?target=$tracking"
  if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "DELAY_CLEARED"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
    echo "FAIL $tracking cleared message $HTTP_BODY"
    exit 1
  fi
done
echo "PASS clearing the incident puts the parcels back on the way"

http POST "$FLEET_URL/fleet/delays/$INCIDENT_ID/clear"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second clear HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$NOTIFY_URL/notifications?target=$TRACK_A"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "DELAY_CLEARED"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
  echo "FAIL second clear sent another message $HTTP_BODY"
  exit 1
fi
echo "PASS clearing again leaves the parcels and the message"

http POST "$AI_URL/plans" "{
  \"incidentId\": $INCIDENT_ID,
  \"reason\": \"BREAKDOWN\",
  \"trackingNos\": [\"$TRACK_A\"]
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL plan after clear expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a cleared incident does not take another plan"

http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"TRAFFIC\",\"detail\":\"one stop\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ONE_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$AI_URL/plans" "{
  \"incidentId\": $ONE_ID,
  \"reason\": \"TRAFFIC\",
  \"trackingNos\": [\"$TRACK_D\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL one-stop plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ONE_PLAN="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$AI_URL/plans/$ONE_PLAN/reject" "{\"anotherSuggestion\":true}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL one stop expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$AI_URL/plans/$ONE_PLAN"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("status") == "PENDING" else 1)
'; then
  echo "FAIL one-stop plan changed $HTTP_BODY"
  exit 1
fi
http POST "$AI_URL/plans/$ONE_PLAN/revise" "{\"trackingNos\":[\"$TRACK_D\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL revise HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ranked = body.get("rankedParcels") or []
ok = body.get("status") == "PENDING" and body.get("source") == "MANUAL" and len(ranked) == 1 and not body.get("suggestions")
sys.exit(0 if ok else 1)
'; then
  echo "FAIL revise body $HTTP_BODY"
  exit 1
fi
echo "PASS one stop stays pending and can be edited by hand"

http POST "$FLEET_URL/fleet/delays/$ONE_ID/clear"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL clear one-stop HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$COURIER_ID,\"reason\":\"OTHER\",\"detail\":\"manual\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL third delay HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
MANUAL_INCIDENT="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$AI_URL/plans" "{
  \"incidentId\": $MANUAL_INCIDENT,
  \"reason\": \"OTHER\",
  \"trackingNos\": [\"$TRACK_A\", \"$TRACK_B\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL manual draft HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
MANUAL_PLAN="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$AI_URL/plans/$MANUAL_PLAN/reject" "{\"anotherSuggestion\":false}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL decline suggestion HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("status") == "REJECTED" else 1)
'; then
  echo "FAIL decline body $HTTP_BODY"
  exit 1
fi
if [ "$(status_of "$TRACK_A")" != "OUT_FOR_DELIVERY" ]; then
  echo "FAIL declining a plan changed the parcel"
  exit 1
fi
http POST "$AI_URL/plans/$MANUAL_PLAN/revise" "{\"trackingNos\":[\"$TRACK_B\", \"$TRACK_A\"]}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL revise rejected expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$AI_URL/plans" "{
  \"incidentId\": $MANUAL_INCIDENT,
  \"reason\": \"OTHER\",
  \"manual\": true,
  \"trackingNos\": [\"$TRACK_B\", \"$TRACK_A\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL manual plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ranked = [item.get("trackingNo") for item in (body.get("rankedParcels") or [])]
ok = body.get("status") == "PENDING" and body.get("source") == "MANUAL" and ranked == [sys.argv[1], sys.argv[2]]
sys.exit(0 if ok else 1)
' "$TRACK_B" "$TRACK_A"; then
  echo "FAIL manual body $HTTP_BODY"
  exit 1
fi
echo "PASS declining a suggestion leaves room for a manual order"
