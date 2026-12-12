#!/bin/bash
# The owner can read every branch. Deactivating the owner is refused.
# A seated manager is not created here, because that claim code stays in the email.
# Usage: bash DEE-Go/scripts/test-accounts.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"

auth() {
  local method="$1" url="$2" token="$3" body="${4:-}"
  local tmp status=0
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  if [ -n "$body" ]; then
    HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H "Authorization: Bearer $token" \
      -H 'Content-Type: application/json' \
      -d "$body")" || status=$?
  else
    HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H "Authorization: Bearer $token")" || status=$?
  fi
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}

register_owner() {
  local tag="$1"
  http POST "$USER_URL/auth/register" "{
    \"email\": \"accounts.${tag}.${STAMP}@deego.test\",
    \"password\": \"secret12\",
    \"fullName\": \"Accounts Owner ${tag}\",
    \"role\": \"MANAGER\",
    \"organizationName\": \"Accounts Co ${tag} ${STAMP}\"
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

register_owner a
OWNER_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
OWNER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"
MAIN_BRANCH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
EMAIL="accounts.a.${STAMP}@deego.test"

http GET "$USER_URL/auth/organizations/$ORG_ID/branches"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL branch list without a token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the branch list requires a login"

auth GET "$USER_URL/auth/branches/$MAIN_BRANCH/accounts" "$OWNER_ACCESS"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL account list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
ok = (
    len(rows) == 1
    and rows[0].get("userId") == int(sys.argv[1])
    and rows[0].get("email") == sys.argv[2]
    and rows[0].get("role") == "OWNER"
    and rows[0].get("enabled") is True
    and rows[0].get("branchId") == int(sys.argv[3])
    and "password" not in rows[0]
    and "passwordHash" not in rows[0]
)
sys.exit(0 if ok else 1)
' "$OWNER_ID" "$EMAIL" "$MAIN_BRANCH"; then
  echo "FAIL main accounts $HTTP_BODY"
  exit 1
fi
echo "PASS the owner is listed on the main branch"

auth POST "$USER_URL/auth/branches" "$OWNER_ACCESS" "{
  \"name\": \"North\",
  \"managerEmail\": \"north.accounts.${STAMP}@deego.test\",
  \"managerName\": \"North Manager\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create branch HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
auth GET "$USER_URL/auth/branches/$NORTH/accounts" "$OWNER_ACCESS"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL north accounts HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin)==[] else 1)'; then
  echo "FAIL a new branch has no seated account yet $HTTP_BODY"
  exit 1
fi
echo "PASS the owner can read another branch"

http GET "$USER_URL/auth/branches/$MAIN_BRANCH/accounts"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL account list without a token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the account list requires a login"

auth GET "$USER_URL/auth/branches/999999999/accounts" "$OWNER_ACCESS"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown branch expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown branch is rejected"

register_owner b
OTHER_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
auth GET "$USER_URL/auth/organizations/$ORG_ID/branches" "$OTHER_ACCESS"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other organization expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$USER_URL/auth/branches/$MAIN_BRANCH/accounts" "$OTHER_ACCESS"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other organization accounts expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS another organization cannot read these accounts"

http POST "$USER_URL/auth/register" "{
  \"email\": \"accounts.out.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Outsider\",
  \"role\": \"COURIER\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL outsider register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OUT_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
auth GET "$USER_URL/auth/branches/$MAIN_BRANCH/accounts" "$OUT_ACCESS"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL outsider accounts expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth POST "$USER_URL/auth/accounts/$OWNER_ID/deactivate" "$OUT_ACCESS"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL outsider deactivate expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS someone outside the organization cannot manage accounts"

http POST "$USER_URL/auth/accounts/$OWNER_ID/deactivate"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL deactivate without a token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS deactivating an account requires a login"

auth POST "$USER_URL/auth/accounts/$OWNER_ID/deactivate" "$OWNER_ACCESS"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL deactivate owner expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner stays active"

auth POST "$USER_URL/auth/accounts/999999999/deactivate" "$OWNER_ACCESS"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown account expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown account is rejected"

auth POST "$USER_URL/auth/accounts/$OWNER_ID/deactivate" "$OTHER_ACCESS"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL other organization deactivate expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS another organization cannot deactivate this account"

echo "ACCOUNT CHECKS PASSED"
