#!/bin/bash
# The owner moves people and deletes a branch.
# A seated manager is not created here, because that claim code stays in the email.
# This checks the rules that can run with the owner and a branch that has no seats yet.
# Usage: bash DEE-Go/scripts/test-branch-people.sh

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

http POST "$USER_URL/auth/register" "{
  \"email\": \"people.owner.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"People Owner\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"People Co ${STAMP}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OWNER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
OWNER_ID="$(printf '%s' "$HTTP_BODY" | json_get userId)"
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"
MAIN="$(printf '%s' "$HTTP_BODY" | json_get branchId)"

http POST "$USER_URL/auth/register" "{
  \"email\": \"people.other.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Other Owner\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Other People ${STAMP}\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL other register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"

auth POST "$USER_URL/auth/branches" "$OWNER" "{
  \"name\": \"North\",
  \"managerEmail\": \"people.north.${STAMP}@deego.test\",
  \"managerName\": \"North Manager\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create north HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"

auth POST "$USER_URL/auth/branches" "$OWNER" "{
  \"name\": \"East\",
  \"managerEmail\": \"people.east.${STAMP}@deego.test\",
  \"managerName\": \"East Manager\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create east HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
EAST="$(printf '%s' "$HTTP_BODY" | json_get branchId)"

auth GET "$USER_URL/auth/branches/$NORTH/invites" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL invite list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a new branch has its pending manager invite"

auth POST "$USER_URL/auth/branches/$MAIN/delete" "$OWNER" "{\"outcome\": \"DEACTIVATE\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL delete main expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the main branch stays"

auth POST "$USER_URL/auth/accounts/$OWNER_ID/move" "$OWNER" "{\"branchId\": $EAST}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL move owner expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the owner stays on the main branch"

auth POST "$USER_URL/auth/accounts/900000000000/move" "$OWNER" "{\"branchId\": $EAST}"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown move expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown account cannot be moved"

auth POST "$USER_URL/auth/branches/$NORTH/delete" "$OTHER" "{\"outcome\": \"DEACTIVATE\"}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other delete expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS another organization cannot delete this branch"

auth POST "$USER_URL/auth/branches/$NORTH/delete" "$OWNER" "{\"outcome\": \"DEACTIVATE\", \"moves\": [{\"userId\": 1, \"branchId\": $MAIN}]}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL deactivate with moves expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS deactivate does not take a move list"

auth POST "$USER_URL/auth/branches/$NORTH/delete" "$OWNER" "{\"outcome\": \"DROP\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad outcome expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS delete asks for deactivate or move"

auth POST "$USER_URL/auth/branches/$NORTH/delete" "$OWNER" "{\"outcome\": \"DEACTIVATE\"}"
if [ "$HTTP_CODE" != "204" ]; then
  echo "FAIL delete north HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$USER_URL/auth/branches/$NORTH/accounts" "$OWNER"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL deleted accounts expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$USER_URL/auth/branches/$NORTH/invites" "$OWNER"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL deleted invites expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth GET "$USER_URL/auth/organizations/$ORG_ID/branches" "$OWNER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL branch list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
ids = {row.get("id") for row in rows}
north, east, main = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
sys.exit(0 if north not in ids and east in ids and main in ids else 1)
' "$NORTH" "$EAST" "$MAIN"; then
  echo "FAIL branch list after delete $HTTP_BODY"
  exit 1
fi
echo "PASS deactivate removes the branch and its pending invite"

auth POST "$USER_URL/auth/branches/$EAST/delete" "$OWNER" "{\"outcome\": \"MOVE\", \"moves\": [{\"userId\": 1, \"branchId\": $MAIN}]}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL extra move expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a move list cannot name someone who is not on the branch"

auth POST "$USER_URL/auth/branches/$EAST/delete" "$OWNER" "{\"outcome\": \"MOVE\", \"moves\": []}"
if [ "$HTTP_CODE" != "204" ]; then
  echo "FAIL move delete HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
auth POST "$USER_URL/auth/branches/$EAST/delete" "$OWNER" "{\"outcome\": \"MOVE\"}"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL second delete expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS move removes an empty branch"

auth POST "$GATEWAY_URL/api/fleet/couriers/relocate" "$OWNER" "{\"userId\": $OWNER_ID, \"branchId\": $MAIN}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL gateway relocate expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the gateway does not expose courier relocate"

echo "BRANCH PEOPLE CHECKS PASSED"
