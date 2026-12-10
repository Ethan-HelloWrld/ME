#!/bin/bash
# Approve a delay plan, then apply it so the courier's stops change.
# Usage: bash DEE-Go/scripts/test-plan-apply.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
TODAY="$(date +%Y-%m-%d)"
COURIER_ID="$((STAMP + 100000))"
TRACK_A="DG-APPLY-A-$STAMP"
TRACK_B="DG-APPLY-B-$STAMP"

http POST "$ROUTE_URL/routes" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$TRACK_A\", \"$TRACK_B\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create route HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OLD_ROUTE="$(printf '%s' "$HTTP_BODY" | json_get id)"
echo "PASS current route $OLD_ROUTE"

http POST "$AI_URL/plans" "{
  \"incidentId\": $STAMP,
  \"reason\": \"BREAKDOWN\",
  \"trackingNos\": [\"$TRACK_B\", \"$TRACK_A\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL draft plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
PLAN_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
echo "PASS plan $PLAN_ID is pending"

http POST "$AI_URL/plans/$PLAN_ID/apply" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\"
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL apply pending expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a pending plan cannot move stops"

http POST "$AI_URL/plans/$PLAN_ID/approve" "{\"decidedByUserId\":1}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL approve HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("status") == "APPROVED" and body.get("proposedRouteId") is None else 1)
'; then
  echo "FAIL approve body $HTTP_BODY"
  exit 1
fi
echo "PASS approving records the decision"

http POST "$AI_URL/plans/$PLAN_ID/apply" "{}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL empty apply expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an apply needs a courier and a date"

http POST "$AI_URL/plans/$PLAN_ID/apply" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL apply HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NEW_ROUTE="$(printf '%s' "$HTTP_BODY" | json_get proposedRouteId)"
if [ -z "$NEW_ROUTE" ] || [ "$NEW_ROUTE" = "None" ] || [ "$NEW_ROUTE" = "$OLD_ROUTE" ]; then
  echo "FAIL apply did not store a new route $HTTP_BODY"
  exit 1
fi
echo "PASS plan applied as route $NEW_ROUTE"

http GET "$ROUTE_URL/routes/$OLD_ROUTE/map"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
stops = body.get("stops") or []
ok = body.get("status") == "SUPERSEDED" and stops and all(stop.get("stopStatus") == "REASSIGNED" for stop in stops)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL old route $HTTP_BODY"
  exit 1
fi
echo "PASS the old route is superseded"

http GET "$ROUTE_URL/routes/$NEW_ROUTE/map"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
stops = body.get("stops") or []
ok = (
    body.get("status") == "PLANNED"
    and len(stops) == 2
    and stops[0].get("trackingNo") == sys.argv[1]
    and stops[0].get("sequenceNo") == 1
    and stops[1].get("trackingNo") == sys.argv[2]
)
sys.exit(0 if ok else 1)
' "$TRACK_B" "$TRACK_A"; then
  echo "FAIL new route $HTTP_BODY"
  exit 1
fi
echo "PASS the new route leads with $TRACK_B"

http GET "$NOTIFY_URL/notifications?target=$TRACK_B"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "DELAY_APPROVED" and row.get("channel") == "WS" and row.get("status") == "SENT"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
  echo "FAIL delay message $HTTP_BODY"
  exit 1
fi
echo "PASS one delay message was stored"

http POST "$AI_URL/plans/$PLAN_ID/apply" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second apply HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
SECOND="$(printf '%s' "$HTTP_BODY" | json_get proposedRouteId)"
if [ "$SECOND" != "$NEW_ROUTE" ]; then
  echo "FAIL second apply expected route $NEW_ROUTE got $SECOND"
  exit 1
fi
http GET "$NOTIFY_URL/notifications?target=$TRACK_B"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "DELAY_APPROVED"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
  echo "FAIL second apply sent another message $HTTP_BODY"
  exit 1
fi
echo "PASS applying again keeps the same route and the same message"

http POST "$AI_URL/plans" "{
  \"incidentId\": $((STAMP + 1)),
  \"reason\": \"TRAFFIC\",
  \"trackingNos\": [\"$TRACK_A\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
REJECTED_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$AI_URL/plans/$REJECTED_ID/reject" "{\"decidedByUserId\":1,\"anotherSuggestion\":false}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL reject HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$AI_URL/plans/$REJECTED_ID/apply" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\"
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL apply rejected expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a rejected plan cannot move stops"

http POST "$AI_URL/plans/999999999/apply" "{
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\"
}"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown plan expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS unknown plan is rejected"
