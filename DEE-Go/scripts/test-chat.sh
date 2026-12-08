#!/bin/bash
# Open a chat, then ask for an answer, a guide, and a draft.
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
