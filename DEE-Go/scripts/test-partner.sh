#!/bin/bash
# A logged-in caller books, reads, and reschedules parcels for their own organization.
# Usage: bash DEE-Go/scripts/test-partner.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

http_auth() {
  local method="$1" url="$2" token="$3" body="${4:-}"
  local tmp status=0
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

STAMP="$(date +%s)"
BOOK='{
  "organizationId": 999999,
  "senderName": "Partner Co",
  "senderAddress": "12 Warehouse Rd",
  "recipientName": "Ada Partner",
  "recipientPhone": "555-0164",
  "recipientAddress": "88 Market St",
  "weightKg": 1.0
}'

http POST "$GATEWAY_URL/partner/v1/shipments" "$BOOK"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL missing token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a partner call without a token is rejected"

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"partner.none.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"No Org\",
  \"role\": \"CUSTOMER\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register without an organization HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NONE="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
http_auth POST "$GATEWAY_URL/partner/v1/shipments" "$NONE" "$BOOK"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL caller without an organization expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a caller without an organization is refused"

register() {
  local email="$1" org="$2"
  http POST "$GATEWAY_URL/api/auth/register" "{
    \"email\": \"$email\",
    \"password\": \"secret12\",
    \"fullName\": \"Partner Tester\",
    \"role\": \"MANAGER\",
    \"organizationName\": \"$org\"
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

register "partner.a.${STAMP}@deego.test" "Partner A $STAMP"
TOKEN="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"

http_auth POST "$GATEWAY_URL/partner/v1/shipments" "$TOKEN" "$BOOK"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL book HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
ORG="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
LABEL="$(printf '%s' "$HTTP_BODY" | json_get labelUrl)"
STATUS="$(printf '%s' "$HTTP_BODY" | json_get status)"
if [ "$STATUS" != "CREATED" ] || [ "$ORG" = "999999" ] || [ "$LABEL" != "/labels/${TRACKING}.pdf" ]; then
  echo "FAIL book stored the wrong parcel $HTTP_BODY"
  exit 1
fi
echo "PASS book uses the caller's organization"

http_auth GET "$GATEWAY_URL/partner/v1/shipments/$TRACKING" "$TOKEN"
if [ "$HTTP_CODE" != "200" ] || [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CREATED" ]; then
  echo "FAIL track HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS track returns the parcel"

http_auth GET "$GATEWAY_URL/partner/v1/shipments/$TRACKING/label" "$TOKEN"
if [ "$HTTP_CODE" != "200" ] || [ "$(printf '%s' "$HTTP_BODY" | json_get labelUrl)" != "$LABEL" ]; then
  echo "FAIL label HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS label returns the stored path"

register "partner.b.${STAMP}@deego.test" "Partner B $STAMP"
OTHER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
http_auth GET "$GATEWAY_URL/partner/v1/shipments/$TRACKING" "$OTHER"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other organization expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS another organization is refused"

http_auth POST "$GATEWAY_URL/partner/v1/shipments/$TRACKING/reschedule" "$TOKEN" "{}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL missing promised end expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a reschedule needs a promised end"

http_auth POST "$GATEWAY_URL/partner/v1/shipments/$TRACKING/reschedule" "$TOKEN" "{
  \"promisedStart\": \"2026-12-21T18:00:00\",
  \"promisedEnd\": \"2026-12-20T18:00:00\"
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL invalid window expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a backwards promised window is rejected"

http_auth POST "$GATEWAY_URL/partner/v1/shipments/$TRACKING/reschedule" "$TOKEN" "{
  \"promisedEnd\": \"2026-12-20T18:00:00\"
}"
if [ "$HTTP_CODE" != "200" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "RESCHEDULED" ] \
    || [ "$(printf '%s' "$HTTP_BODY" | json_get promisedEnd)" != "2026-12-20T18:00:00" ]; then
  echo "FAIL reschedule HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS reschedule sets the new window"

http_auth PATCH "$GATEWAY_URL/api/shipments/$TRACKING/status" "$TOKEN" "{\"status\":\"DELIVERED\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL mark delivered HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http_auth POST "$GATEWAY_URL/partner/v1/shipments/$TRACKING/reschedule" "$TOKEN" "{
  \"promisedEnd\": \"2026-12-22T18:00:00\"
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL closed parcel expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a delivered parcel cannot be rescheduled"
