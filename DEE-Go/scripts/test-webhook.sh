#!/bin/bash
# Register a partner webhook and queue one event. The partner is not called yet.
# Usage: bash DEE-Go/scripts/test-webhook.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
URL="https://partner.example/deego/$STAMP"

http POST "$NOTIFY_URL/webhooks" "{
  \"organizationId\": $STAMP,
  \"url\": \"ftp://partner.example/hooks\",
  \"secret\": \"demo-secret\",
  \"eventTypes\": \"SCAN_ARRIVED\"
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad url expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a non-http url is rejected"

http POST "$NOTIFY_URL/webhooks" "{
  \"organizationId\": $STAMP,
  \"url\": \"$URL\",
  \"secret\": \"demo-secret\",
  \"eventTypes\": \"scan_arrived, DELAY_APPROVED\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register webhook HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
HOOK_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = (
    body.get("organizationId") == int(sys.argv[1])
    and body.get("url") == sys.argv[2]
    and body.get("eventTypes") == "SCAN_ARRIVED,DELAY_APPROVED"
    and body.get("enabled") is True
    and "secret" not in body
)
sys.exit(0 if ok else 1)
' "$STAMP" "$URL"; then
  echo "FAIL webhook body $HTTP_BODY"
  exit 1
fi
echo "PASS webhook $HOOK_ID is enabled"

http POST "$NOTIFY_URL/webhooks" "{
  \"organizationId\": $STAMP,
  \"url\": \"$URL\",
  \"secret\": \"other-secret\",
  \"eventTypes\": \"SCAN_BOOKED\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL repeat webhook HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
AGAIN="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$AGAIN" != "$HOOK_ID" ]; then
  echo "FAIL open webhook expected id $HOOK_ID got $AGAIN"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("eventTypes") == "SCAN_ARRIVED,DELAY_APPROVED" else 1)
'; then
  echo "FAIL repeat changed the endpoint $HTTP_BODY"
  exit 1
fi
echo "PASS a second registration returns the same webhook"

http GET "$NOTIFY_URL/webhooks?organizationId=$STAMP"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if len(rows) == 1 and rows[0].get("id") == int(sys.argv[1]) else 1)
' "$HOOK_ID"; then
  echo "FAIL list $HTTP_BODY"
  exit 1
fi
echo "PASS the organization has one webhook"

http GET "$NOTIFY_URL/webhooks?organizationId=999999999"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
sys.exit(0 if rows == [] else 1)
'; then
  echo "FAIL empty list $HTTP_BODY"
  exit 1
fi
echo "PASS an organization with no webhook returns an empty list"

http POST "$NOTIFY_URL/webhooks/$HOOK_ID/events" '{
  "eventType": "SCAN_BOOKED",
  "payloadJson": "{\"trackingNo\":\"DG-1\"}"
}'
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL unexpected event expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an event outside the list is rejected"

http POST "$NOTIFY_URL/webhooks/$HOOK_ID/events" '{
  "eventType": "scan_arrived",
  "payloadJson": "{\"trackingNo\":\"DG-1\"}"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL queue event HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = (
    body.get("endpointId") == int(sys.argv[1])
    and body.get("eventType") == "SCAN_ARRIVED"
    and body.get("status") == "FAILED"
    and body.get("attempt") == 1
    and body.get("httpStatus") is None
    and body.get("nextRetryAt")
)
sys.exit(0 if ok else 1)
' "$HOOK_ID"; then
  echo "FAIL unreachable delivery $HTTP_BODY"
  exit 1
fi
DELIVERY_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
echo "PASS an unreachable partner can be retried"

http POST "$NOTIFY_URL/webhooks/deliveries/$DELIVERY_ID/retry"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL retry HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("status") == "FAILED" and body.get("attempt") == 2 and body.get("nextRetryAt")
sys.exit(0 if ok else 1)
'; then
  echo "FAIL second attempt $HTTP_BODY"
  exit 1
fi
echo "PASS the second attempt is still waiting"

http POST "$NOTIFY_URL/webhooks/deliveries/$DELIVERY_ID/retry"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL third retry HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("status") == "FAILED" and body.get("attempt") == 3 and body.get("nextRetryAt") is None
sys.exit(0 if ok else 1)
'; then
  echo "FAIL final attempt $HTTP_BODY"
  exit 1
fi
echo "PASS the third attempt is the last one"

http POST "$NOTIFY_URL/webhooks/deliveries/$DELIVERY_ID/retry"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL exhausted retry expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a finished failure cannot be retried"

http POST "$NOTIFY_URL/webhooks" "{
  \"organizationId\": $STAMP,
  \"url\": \"http://127.0.0.1:8087/notifications\",
  \"secret\": \"demo-secret\",
  \"eventTypes\": \"SCAN_SORTED\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register sink HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
SINK_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$NOTIFY_URL/webhooks/$SINK_ID/events" "{
  \"eventType\": \"SCAN_SORTED\",
  \"payloadJson\": \"{\\\"channel\\\":\\\"WS\\\",\\\"target\\\":\\\"WH-$STAMP\\\",\\\"templateKey\\\":\\\"SCAN_SORTED\\\",\\\"payloadJson\\\":\\\"{}\\\"}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL deliver HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
SENT_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = (
    body.get("status") == "SENT"
    and body.get("attempt") == 1
    and body.get("httpStatus") == 200
    and body.get("eventType") == "SCAN_SORTED"
)
sys.exit(0 if ok else 1)
'; then
  echo "FAIL sent delivery $HTTP_BODY"
  exit 1
fi
http GET "$NOTIFY_URL/notifications?target=WH-$STAMP"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "SCAN_SORTED" and row.get("channel") == "WS" and row.get("status") == "SENT"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
  echo "FAIL delivered notification $HTTP_BODY"
  exit 1
fi
echo "PASS the partner call was delivered"
http POST "$NOTIFY_URL/webhooks/deliveries/$SENT_ID/retry"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL sent retry HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("status") == "SENT" and body.get("attempt") == 1 and body.get("nextRetryAt") is None else 1)
'; then
  echo "FAIL sent retry body $HTTP_BODY"
  exit 1
fi
http GET "$NOTIFY_URL/notifications?target=WH-$STAMP"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
matches = [row for row in rows if row.get("templateKey") == "SCAN_SORTED"]
sys.exit(0 if len(matches) == 1 else 1)
'; then
  echo "FAIL retry sent another notification $HTTP_BODY"
  exit 1
fi
echo "PASS a sent delivery is not sent again"

http POST "$NOTIFY_URL/webhooks" "{
  \"organizationId\": $STAMP,
  \"url\": \"http://127.0.0.1:8087/actuator/health\",
  \"secret\": \"demo-secret\",
  \"eventTypes\": \"SCAN_ARRIVED\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register rejected url HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
REJECT_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$NOTIFY_URL/webhooks/$REJECT_ID/events" '{
  "eventType": "SCAN_ARRIVED",
  "payloadJson": "{\"trackingNo\":\"DG-1\"}"
}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL rejected delivery HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
REJECTED_DELIVERY="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("status") == "FAILED" and body.get("httpStatus") == 405 and body.get("nextRetryAt") is None
sys.exit(0 if ok else 1)
'; then
  echo "FAIL rejected body $HTTP_BODY"
  exit 1
fi
http POST "$NOTIFY_URL/webhooks/deliveries/$REJECTED_DELIVERY/retry"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL rejected retry expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a rejected payload is not retried"

http POST "$NOTIFY_URL/webhooks/deliveries/999999999/retry"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown delivery expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown delivery is rejected"

http POST "$NOTIFY_URL/webhooks/999999999/events" '{
  "eventType": "SCAN_ARRIVED",
  "payloadJson": "{}"
}'
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown webhook expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown webhook is rejected"
