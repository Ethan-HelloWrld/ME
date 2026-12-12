#!/bin/bash
# Register a fresh customer, then log in with the same password.
# Usage: bash DEE-Go/scripts/test-auth.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="test.${STAMP}@deego.test"

auth() {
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
BRANCH_ID="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
TEAM_ID="$(printf '%s' "$HTTP_BODY" | json_get teamId)"
if [ -z "$BRANCH_ID" ] || [ "$BRANCH_ID" = "None" ] || [ -z "$TEAM_ID" ] || [ "$TEAM_ID" = "None" ]; then
  echo "FAIL register did not open a main branch $HTTP_BODY"
  exit 1
fi
echo "PASS register organizationId=$ORG_ID branchId=$BRANCH_ID"
ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"

auth GET "$USER_URL/auth/organizations/$ORG_ID/branches" "$ACCESS"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL list branches HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
ok = (
    len(rows) == 1
    and rows[0].get("mainBranch") is True
    and rows[0].get("name") == "Main"
    and rows[0].get("teamName") == "Main"
    and rows[0].get("id") == int(sys.argv[1])
)
sys.exit(0 if ok else 1)
' "$BRANCH_ID"; then
  echo "FAIL main branch $HTTP_BODY"
  exit 1
fi
echo "PASS the organization has one main branch and one team"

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
LOGIN_BRANCH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
if [ "$LOGIN_BRANCH" != "$BRANCH_ID" ]; then
  echo "FAIL login branch expected $BRANCH_ID got $HTTP_BODY"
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
