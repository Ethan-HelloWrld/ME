#!/bin/bash
# Open a chat, then ask for an answer, a guide, and a draft.
# ANSWER matches a tracking number or the words "late today" when AI_API_KEY is empty.
# A later turn can say "it", then confirm a cancel or a release. "That's all" ends that chat.
# "stops left" names the courier with the most pending stops today.
# GUIDE and PREPARE stay fixed sentences and do not call a model.
# Usage: bash DEE-Go/scripts/test-chat.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

http POST "$AI_URL/chats" '{"userId":1,"message":"   "}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL blank message expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a blank message is rejected"

http POST "$AI_URL/chats" '{"message":"Where is the parcel?"}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL missing user expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a chat needs a user"

http POST "$AI_URL/chats" '{"userId":1,"mode":"PIGEON","message":"Where is the parcel?"}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad mode expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown mode is rejected"

http POST "$AI_URL/chats" '{
  "userId": 1,
  "organizationId": 9,
  "mode": "answer",
  "message": "Where is parcel DG-1001?"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL start chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
CHAT_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
ok = (
    body.get("userId") == 1
    and body.get("organizationId") == 9
    and body.get("mode") == "ANSWER"
    and len(messages) == 2
    and messages[0].get("role") == "USER"
    and messages[0].get("content") == "Where is parcel DG-1001?"
    and messages[1].get("role") == "ASSISTANT"
    and messages[1].get("content") == "I can look this up in DEE-Go. You asked: Where is parcel DG-1001?"
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL chat body $HTTP_BODY"
  exit 1
fi
echo "PASS chat $CHAT_ID answered"

http GET "$AI_URL/chats/$CHAT_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL read chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("id") == int(sys.argv[1]) and len(body.get("messages") or []) == 2 else 1)
' "$CHAT_ID"; then
  echo "FAIL read body $HTTP_BODY"
  exit 1
fi
echo "PASS the chat can be read back"

http POST "$AI_URL/chats/$CHAT_ID/messages" '{
  "mode": "GUIDE",
  "message": "How do I approve a plan?"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL guide HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
ok = (
    body.get("mode") == "GUIDE"
    and len(messages) == 4
    and messages[-1].get("role") == "ASSISTANT"
    and messages[-1].get("content") == "Do this yourself in the console. You asked: How do I approve a plan?"
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL guide body $HTTP_BODY"
  exit 1
fi
echo "PASS the chat can guide"

http POST "$AI_URL/chats/$CHAT_ID/messages" '{"message":"Which courier has the most stops left?"}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL follow-up HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
ok = (
    body.get("mode") == "GUIDE"
    and len(messages) == 6
    and messages[-1].get("content") == "Do this yourself in the console. You asked: Which courier has the most stops left?"
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL follow-up body $HTTP_BODY"
  exit 1
fi
echo "PASS a follow-up keeps the current mode"

http POST "$AI_URL/chats/$CHAT_ID/messages" '{
  "mode": "PREPARE",
  "message": "Register a box of candles"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL prepare HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
ok = (
    body.get("mode") == "PREPARE"
    and len(messages) == 8
    and messages[-1].get("content") == "Here is a draft. Confirm it before anything is submitted. You asked: Register a box of candles"
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL prepare body $HTTP_BODY"
  exit 1
fi
echo "PASS the chat can prepare a draft"

http POST "$AI_URL/chats" '{"userId":1,"message":"How many deliveries are late today?"}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$OTHER" = "$CHAT_ID" ]; then
  echo "FAIL a new question reused chat $CHAT_ID"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("mode") == "ANSWER" and body.get("organizationId") is None else 1)
'; then
  echo "FAIL second chat body $HTTP_BODY"
  exit 1
fi
echo "PASS a new question opens chat $OTHER"

http GET "$AI_URL/chats/999999999"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown chat expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown chat is rejected"

http POST "$AI_URL/chats/999999999/messages" '{"message":"Hello"}'
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown turn expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a turn on an unknown chat is rejected"

STAMP="$(date +%s)"
http POST "$USER_URL/auth/register" "{
  \"email\": \"chat.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Chat Shipper\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Chat Co ${STAMP}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"senderName\": \"Chat Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Chat Buyer\",
  \"recipientPhone\": \"555-0100\",
  \"recipientAddress\": \"88 Market St\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create shipment HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"

http POST "$AI_URL/chats" "{
  \"userId\": 1,
  \"mode\": \"ANSWER\",
  \"message\": \"Where is parcel $TRACKING?\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL parcel chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
sys.exit(0 if messages and messages[-1].get("content") == "Parcel " + sys.argv[1] + " is CREATED." else 1)
' "$TRACKING"; then
  echo "FAIL parcel answer $HTTP_BODY"
  exit 1
fi
echo "PASS the chat reports $TRACKING as CREATED"

http POST "$AI_URL/chats" '{
  "userId": 1,
  "mode": "ANSWER",
  "message": "Where is parcel DG20990101-0001?"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL missing parcel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
sys.exit(0 if messages and messages[-1].get("content") == "Parcel DG20990101-0001 was not found." else 1)
'; then
  echo "FAIL missing parcel answer $HTTP_BODY"
  exit 1
fi
echo "PASS a missing parcel is reported"

http POST "$AI_URL/chats" "{
  \"userId\": 1,
  \"mode\": \"GUIDE\",
  \"message\": \"Where is parcel $TRACKING?\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL guide parcel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
expected = "Do this yourself in the console. You asked: Where is parcel " + sys.argv[1] + "?"
sys.exit(0 if messages and messages[-1].get("content") == expected else 1)
' "$TRACKING"; then
  echo "FAIL guide parcel $HTTP_BODY"
  exit 1
fi
echo "PASS a guide keeps the fixed reply"

record_day() {
  local day="$1" late="$2"
  http POST "$ANALYTICS_URL/analytics/days" "{
    \"day\": \"$day\",
    \"delivery\": {\"delivered\": 4, \"onTime\": 1, \"late\": $late, \"failed\": 0},
    \"fleet\": {\"activeCouriers\": 1, \"stopsCompleted\": 0, \"incidents\": 0},
    \"warehouse\": {\"arrived\": 1, \"sorted\": 1, \"backlogPeak\": 0}
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL record $day HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

TODAY="$(date +%Y-%m-%d)"
YESTERDAY="$(python3 -c 'import datetime; print((datetime.date.today()-datetime.timedelta(days=1)).isoformat())')"
record_day "$TODAY" 3
record_day "$YESTERDAY" 3

http POST "$AI_URL/chats" '{
  "userId": 1,
  "mode": "ANSWER",
  "message": "How many deliveries are late today?"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL late chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
sys.exit(0 if messages and messages[-1].get("content") == "3 deliveries are late today." else 1)
'; then
  echo "FAIL late answer $HTTP_BODY"
  exit 1
fi
echo "PASS the chat reports 3 late deliveries"

http POST "$AI_URL/chats" '{
  "userId": 1,
  "mode": "GUIDE",
  "message": "How many deliveries are late today?"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL late guide HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
expected = "Do this yourself in the console. You asked: How many deliveries are late today?"
sys.exit(0 if messages and messages[-1].get("content") == expected else 1)
'; then
  echo "FAIL late guide $HTTP_BODY"
  exit 1
fi
echo "PASS a late question in guide keeps the fixed reply"

expect_last() {
  local expected="$1"
  if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
messages = body.get("messages") or []
sys.exit(0 if messages and messages[-1].get("content") == sys.argv[1] else 1)
' "$expected"; then
    echo "FAIL chat reply expected [$expected] got $HTTP_BODY"
    exit 1
  fi
}

say() {
  local chat_id="$1"
  local message="$2"
  http POST "$AI_URL/chats/$chat_id/messages" "{\"message\":$(printf '%s' "$message" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))')}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL turn [$message] HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

http POST "$AI_URL/chats" "{\"userId\":1,\"mode\":\"ANSWER\",\"message\":\"Where is parcel $TRACKING?\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL conversation HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
LIVE="$(printf '%s' "$HTTP_BODY" | json_get id)"
expect_last "Parcel $TRACKING is CREATED."

say "$LIVE" "Where is it?"
expect_last "Parcel $TRACKING is CREATED."
echo "PASS a follow-up can say it"

say "$LIVE" "Cancel it"
expect_last "Cancel parcel $TRACKING? Confirm before it is cancelled."
http GET "$SHIP_URL/shipments/$TRACKING"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CREATED" ]; then
  echo "FAIL cancel was applied before confirmation $HTTP_BODY"
  exit 1
fi
echo "PASS cancel waits for confirmation"

say "$LIVE" "no"
expect_last "Nothing was changed."
http GET "$SHIP_URL/shipments/$TRACKING"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CREATED" ]; then
  echo "FAIL a refusal changed the parcel $HTTP_BODY"
  exit 1
fi
echo "PASS no leaves the parcel alone"

say "$LIVE" "Cancel it"
expect_last "Cancel parcel $TRACKING? Confirm before it is cancelled."
say "$LIVE" "yes"
expect_last "Parcel $TRACKING is CANCELLED."
http GET "$SHIP_URL/shipments/$TRACKING"
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CANCELLED" ]; then
  echo "FAIL confirmed cancel status $HTTP_BODY"
  exit 1
fi
echo "PASS yes cancels the parcel"

say "$LIVE" "Release it"
expect_last "Release parcel $TRACKING? Confirm before the hold is cleared."
say "$LIVE" "yes"
expect_last "Parcel $TRACKING is already closed."
echo "PASS a closed parcel is not released"

say "$LIVE" "That's all"
expect_last "All set."
say "$LIVE" "Where is it?"
expect_last "This conversation is finished."
echo "PASS that's all ends the conversation"

http POST "$AI_URL/chats" '{"userId":1,"mode":"ANSWER","message":"Cancel it"}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL cancel without a parcel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
expect_last "Tell me the tracking number first."
echo "PASS cancel without a parcel asks for the number"

http POST "$SHIP_URL/shipments" "{
  \"organizationId\": $ORG_ID,
  \"senderName\": \"Chat Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Held Buyer\",
  \"recipientPhone\": \"555-0101\",
  \"recipientAddress\": \"89 Market St\",
  \"pickup\": \"HELD\",
  \"holdReason\": \"NOT_AT_BRANCH\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL held shipment HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
HELD="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
http POST "$AI_URL/chats" "{\"userId\":1,\"mode\":\"ANSWER\",\"message\":\"Where is parcel $HELD?\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL held chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
HELD_CHAT="$(printf '%s' "$HTTP_BODY" | json_get id)"
say "$HELD_CHAT" "Release it"
expect_last "Release parcel $HELD? Confirm before the hold is cleared."
http GET "$SHIP_URL/shipments/$HELD"
if [ "$(printf '%s' "$HTTP_BODY" | json_get pickup)" != "HELD" ]; then
  echo "FAIL release was applied before confirmation $HTTP_BODY"
  exit 1
fi
say "$HELD_CHAT" "yes"
expect_last "Parcel $HELD is released."
http GET "$SHIP_URL/shipments/$HELD"
if [ "$(printf '%s' "$HTTP_BODY" | json_get pickup)" != "READY" ]; then
  echo "FAIL confirmed release pickup $HTTP_BODY"
  exit 1
fi
echo "PASS yes releases the hold"

http GET "$ROUTE_URL/routes/pending"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL pending without a day expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS pending stops need a day"

FAR="$(python3 -c 'import datetime,sys; print((datetime.date(2099,1,1)+datetime.timedelta(days=int(sys.argv[1])%300)).isoformat())' "$STAMP")"
NONE="$(python3 -c 'import datetime,sys; print((datetime.date(2099,1,1)+datetime.timedelta(days=400+int(sys.argv[1])%300)).isoformat())' "$STAMP")"
http POST "$ROUTE_URL/routes" "{
  \"courierId\": 40,
  \"serviceDate\": \"$FAR\",
  \"trackingNos\": [\"DG20990615-0040\", \"DG20990615-0041\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route for courier 40 HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$ROUTE_URL/routes" "{
  \"courierId\": 50,
  \"serviceDate\": \"$FAR\",
  \"trackingNos\": [\"DG20990615-0050\", \"DG20990615-0051\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route for courier 50 HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$ROUTE_URL/routes" "{
  \"courierId\": 90,
  \"serviceDate\": \"$FAR\",
  \"trackingNos\": [\"DG20990615-0090\"]
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL route for courier 90 HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$ROUTE_URL/routes/pending?day=$FAR"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL pending leader HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("courierId") == 40 and body.get("pendingStops") == 2 else 1)
'; then
  echo "FAIL pending leader $HTTP_BODY"
  exit 1
fi
echo "PASS courier 40 leads a tie on $FAR"

http GET "$ROUTE_URL/routes/pending?day=$NONE"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL empty pending HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("courierId") is None and body.get("pendingStops") == 0 else 1)
'; then
  echo "FAIL empty pending $HTTP_BODY"
  exit 1
fi
echo "PASS a day with no pending stops names nobody"

TODAY="$(date +%Y-%m-%d)"
http GET "$ROUTE_URL/routes/pending?day=$TODAY"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL today pending HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
STOPS_SENTENCE="$(printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
courier = body.get("courierId")
count = body.get("pendingStops") or 0
if courier is None or count <= 0:
    print("No courier has stops left today.")
elif count == 1:
    print("Courier %d has 1 stop left, the most today." % int(courier))
else:
    print("Courier %d has %d stops left, the most today." % (int(courier), int(count)))
')"
http POST "$AI_URL/chats" '{"userId":1,"mode":"ANSWER","message":"Which courier has the most stops left?"}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL stops chat HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
expect_last "$STOPS_SENTENCE"
echo "PASS the chat reports who has the most stops left"

http POST "$AI_URL/chats" '{"userId":1,"mode":"GUIDE","message":"Which courier has the most stops left?"}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL stops guide HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
expect_last "Do this yourself in the console. You asked: Which courier has the most stops left?"
echo "PASS a stops question in guide keeps the fixed reply"
