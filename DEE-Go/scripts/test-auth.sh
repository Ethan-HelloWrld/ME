#!/bin/bash
# Register a fresh customer, then log in with the same password.
# Usage: bash DEE-Go/scripts/test-auth.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="test.${STAMP}@deego.test"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Test Shipper $STAMP\",
  \"role\": \"CUSTOMER\",
  \"organizationName\": \"Test Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
echo "PASS register organizationId=$ORG_ID"

http POST "$USER_URL/auth/login" "{\"email\":\"$EMAIL\",\"password\":\"secret12\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL login HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
REFRESH="$(printf '%s' "$HTTP_BODY" | json_get refreshToken)"
ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
if [ -z "$REFRESH" ] || [ -z "$ACCESS" ]; then
  echo "FAIL login did not return both tokens $HTTP_BODY"
  exit 1
fi
echo "PASS login"

http POST "$USER_URL/auth/login" "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL bad password expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS bad password is rejected"

http POST "$USER_URL/auth/refresh" "{\"refreshToken\":\"$REFRESH\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL refresh HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NEXT="$(printf '%s' "$HTTP_BODY" | json_get refreshToken)"
NEXT_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
if [ -z "$NEXT" ] || [ "$NEXT" = "$REFRESH" ]; then
  echo "FAIL refresh did not rotate the token $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get organizationId)" != "$ORG_ID" ]; then
  echo "FAIL refresh lost the organization $HTTP_BODY"
  exit 1
fi
echo "PASS refresh rotates the token"

http POST "$USER_URL/auth/refresh" "{\"refreshToken\":\"$REFRESH\"}"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL used refresh token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the old refresh token is rejected"

http POST "$USER_URL/auth/refresh" "{\"refreshToken\":\"not-a-real-token\"}"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL unknown refresh token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown refresh token is rejected"

logout() {
  local refresh="$1" access="$2"
  local tmp status=0
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X POST "$USER_URL/auth/logout" \
    -H "Authorization: Bearer $access" \
    -H 'Content-Type: application/json' \
    -d "{\"refreshToken\":\"$refresh\"}")" || status=$?
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}

logout "$NEXT" "$NEXT_ACCESS"
if [ "$HTTP_CODE" != "204" ]; then
  echo "FAIL logout HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS logout"

http POST "$USER_URL/auth/refresh" "{\"refreshToken\":\"$NEXT\"}"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL refresh after logout expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
logout "$NEXT" "$NEXT_ACCESS"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL second logout expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a logged-out refresh token cannot be used again"

http POST "$USER_URL/auth/forgot" "{\"email\":\"nobody.${STAMP}@deego.test\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL unknown forgot expected 200 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$USER_URL/auth/forgot" "{\"email\":\"$EMAIL\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL forgot HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS forgot password accepts a known and an unknown email"

http POST "$USER_URL/auth/reset" "{\"token\":\"not-a-reset-token\",\"password\":\"secret12\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad reset token expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$USER_URL/auth/reset" "{\"token\":\"not-a-reset-token\",\"password\":\"short\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL short reset password expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a bad reset token is rejected"
