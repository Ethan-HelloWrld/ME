#!/bin/bash
# The gateway lets /api/auth through and requires an access token everywhere else.
# Usage: bash DEE-Go/scripts/test-gateway.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

http_auth() {
  local method="$1" url="$2" token="$3"
  local tmp status=0
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
    -H "Authorization: Bearer $token")" || status=$?
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}

STAMP="$(date +%s)"
EMAIL="gate.${STAMP}@deego.test"

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Gate Tester\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Gate Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register through the gateway HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TOKEN="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
if [ -z "$TOKEN" ]; then
  echo "FAIL register did not return an access token $HTTP_BODY"
  exit 1
fi
echo "PASS /api/auth/register is open"

http GET "$GATEWAY_URL/api/shipments/NO-SUCH"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL missing token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a shipment read without a token is rejected"

http_auth GET "$GATEWAY_URL/api/shipments/NO-SUCH" "not-a-token"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL bad token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a bad token is rejected"

http_auth GET "$GATEWAY_URL/api/shipments/NO-SUCH" "$TOKEN"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL valid token expected 404 from shipment got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a valid token reaches shipment-service"
