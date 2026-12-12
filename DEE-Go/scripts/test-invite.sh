#!/bin/bash
# An owner invites staff onto the main branch and a manager onto a new branch.
# The claim code stays in the email, so this checks the public rules only.
# Usage: bash DEE-Go/scripts/test-invite.sh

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
    \"email\": \"invite.${tag}.${STAMP}@deego.test\",
    \"password\": \"secret12\",
    \"fullName\": \"Invite Owner ${tag}\",
    \"role\": \"MANAGER\",
    \"organizationName\": \"Invite Co ${tag} ${STAMP}\"
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

register_owner a
OWNER_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
MAIN_BRANCH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
ORG_ID="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"

http POST "$USER_URL/auth/invites" "{
  \"branchId\": $MAIN_BRANCH,
  \"email\": \"staff.${STAMP}@deego.test\",
  \"fullName\": \"Staff Person\",
  \"role\": \"STAFF\"
}"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL invite without a token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an invite requires a login"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": $MAIN_BRANCH,
  \"email\": \"manager.${STAMP}@deego.test\",
  \"fullName\": \"Main Manager\",
  \"role\": \"MANAGER\"
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL manager on main expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS the main branch does not take a manager"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": $MAIN_BRANCH,
  \"email\": \"staff.${STAMP}@deego.test\",
  \"fullName\": \"Staff Person\",
  \"role\": \"PIGEON\"
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad invite role expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an invite role must be manager, staff, or courier"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": $MAIN_BRANCH,
  \"email\": \"staff.${STAMP}@deego.test\",
  \"fullName\": \"Staff Person\",
  \"role\": \"STAFF\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL staff invite HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = (
    body.get("status") == "PENDING"
    and body.get("role") == "STAFF"
    and body.get("email") == sys.argv[1]
    and body.get("fullName") == "Staff Person"
    and "token" not in body
)
sys.exit(0 if ok else 1)
' "staff.${STAMP}@deego.test"; then
  echo "FAIL staff invite body $HTTP_BODY"
  exit 1
fi
echo "PASS a staff invite is stored without the claim code"

auth GET "$USER_URL/auth/branches/$MAIN_BRANCH/invites" "$OWNER_ACCESS"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
ok = len(rows) == 1 and rows[0].get("email") == sys.argv[1] and rows[0].get("status") == "PENDING"
sys.exit(0 if ok else 1)
' "staff.${STAMP}@deego.test"; then
  echo "FAIL invite list $HTTP_BODY"
  exit 1
fi
echo "PASS the pending invite can be listed"

http POST "$USER_URL/auth/invites/claim" "{\"token\":\"not-an-invite\",\"password\":\"secret12\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad claim expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$USER_URL/auth/invites/claim" "{\"token\":\"not-an-invite\",\"password\":\"short\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL short claim password expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a bad claim code is rejected"

auth POST "$USER_URL/auth/branches" "$OWNER_ACCESS" "{\"name\":\"North\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL branch without a manager expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a new branch needs a manager invite"

auth POST "$USER_URL/auth/branches" "$OWNER_ACCESS" "{
  \"name\": \"North\",
  \"managerEmail\": \"north.${STAMP}@deego.test\",
  \"managerName\": \"North Manager\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create branch HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
NORTH="$(printf '%s' "$HTTP_BODY" | json_get branchId)"
if [ "$NORTH" = "$MAIN_BRANCH" ]; then
  echo "FAIL new branch reused the main branch $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("role") == "MANAGER" and body.get("status") == "PENDING" and "token" not in body
sys.exit(0 if ok else 1)
'; then
  echo "FAIL manager invite body $HTTP_BODY"
  exit 1
fi
auth GET "$USER_URL/auth/organizations/$ORG_ID/branches" "$OWNER_ACCESS"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL branch list HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
main = [row for row in rows if row.get("mainBranch") is True]
other = [row for row in rows if row.get("id") == int(sys.argv[1])]
ok = len(rows) == 2 and len(main) == 1 and len(other) == 1 and other[0].get("mainBranch") is False
sys.exit(0 if ok else 1)
' "$NORTH"; then
  echo "FAIL branch list $HTTP_BODY"
  exit 1
fi
echo "PASS a new branch is opened with one manager invite"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": $NORTH,
  \"email\": \"other.manager.${STAMP}@deego.test\",
  \"fullName\": \"Second Manager\",
  \"role\": \"MANAGER\"
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL second manager expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a branch keeps a single manager invite"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": $NORTH,
  \"email\": \"courier.${STAMP}@deego.test\",
  \"fullName\": \"Courier Person\",
  \"role\": \"COURIER\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL courier invite HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a courier can be invited onto a branch"

http POST "$USER_URL/auth/register" "{
  \"email\": \"outsider.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Outsider\",
  \"role\": \"CUSTOMER\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL outsider register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OUTSIDER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
auth POST "$USER_URL/auth/invites" "$OUTSIDER" "{
  \"branchId\": $MAIN_BRANCH,
  \"email\": \"nope.${STAMP}@deego.test\",
  \"fullName\": \"Nope\",
  \"role\": \"STAFF\"
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL outsider invite expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS someone outside the organization cannot invite"

register_owner b
OTHER_ACCESS="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
auth POST "$USER_URL/auth/invites" "$OTHER_ACCESS" "{
  \"branchId\": $NORTH,
  \"email\": \"cross.${STAMP}@deego.test\",
  \"fullName\": \"Cross\",
  \"role\": \"STAFF\"
}"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL cross-organization invite expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an owner cannot invite into another organization"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": 999999999,
  \"email\": \"missing.${STAMP}@deego.test\",
  \"fullName\": \"Missing\",
  \"role\": \"STAFF\"
}"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown branch expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an unknown branch is rejected"

auth POST "$USER_URL/auth/invites" "$OWNER_ACCESS" "{
  \"branchId\": $MAIN_BRANCH,
  \"email\": \"invite.a.${STAMP}@deego.test\",
  \"fullName\": \"Already Here\",
  \"role\": \"STAFF\"
}"
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL invite of a registered email expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an invite cannot use an email that already has an account"
