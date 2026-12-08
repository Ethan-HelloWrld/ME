#!/bin/bash
# Propose a new stop order, apply it, and check the old route, the new route, and the message.
# Usage: bash DEE-Go/scripts/test-proposal.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
TODAY="$(date +%Y-%m-%d)"
COURIER_ID="$STAMP"
TRACK_A="DG-OLD-A-$STAMP"
TRACK_B="DG-OLD-B-$STAMP"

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

http POST "$ROUTE_URL/routes/proposals" "{
  \"delayPlanId\": $STAMP,
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": []
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL empty proposal expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an empty proposal is rejected"

http POST "$ROUTE_URL/routes/proposals" "{
  \"delayPlanId\": $STAMP,
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$TRACK_B\", \"$TRACK_B\"]
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL duplicate proposal expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a repeated stop is rejected"

http POST "$ROUTE_URL/routes/proposals" "{
  \"delayPlanId\": $STAMP,
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$TRACK_B\", \"$TRACK_A\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create proposal HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
PROPOSAL_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
nos = body.get("trackingNos") or []
ok = body.get("status") == "PENDING" and body.get("routeId") is None and body.get("polyline") and nos == [sys.argv[1], sys.argv[2]]
sys.exit(0 if ok else 1)
' "$TRACK_B" "$TRACK_A"; then
  echo "FAIL proposal body $HTTP_BODY"
  exit 1
fi
echo "PASS proposal $PROPOSAL_ID is pending"

http POST "$ROUTE_URL/routes/proposals" "{
  \"delayPlanId\": $STAMP,
  \"courierId\": $COURIER_ID,
  \"serviceDate\": \"$TODAY\",
  \"trackingNos\": [\"$TRACK_A\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL repeat proposal HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
AGAIN="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$AGAIN" != "$PROPOSAL_ID" ]; then
  echo "FAIL open proposal expected id $PROPOSAL_ID got $AGAIN"
  exit 1
fi
echo "PASS a second proposal returns the open one"

http POST "$ROUTE_URL/routes/proposals/$PROPOSAL_ID/apply"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL apply HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NEW_ROUTE="$(printf '%s' "$HTTP_BODY" | json_get routeId)"
if [ "$NEW_ROUTE" = "$OLD_ROUTE" ] || [ -z "$NEW_ROUTE" ] || [ "$NEW_ROUTE" = "None" ]; then
  echo "FAIL apply did not open a new route $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("status") == "APPROVED" else 1)
'; then
  echo "FAIL apply body $HTTP_BODY"
  exit 1
fi
echo "PASS proposal applied as route $NEW_ROUTE"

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

http POST "$ROUTE_URL/routes/proposals/$PROPOSAL_ID/apply"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second apply HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
SECOND="$(printf '%s' "$HTTP_BODY" | json_get routeId)"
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

http GET "$ROUTE_URL/routes/proposals/999999999"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown proposal expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS unknown proposal is rejected"
