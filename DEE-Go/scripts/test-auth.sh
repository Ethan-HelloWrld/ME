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
echo "PASS login"

http POST "$USER_URL/auth/login" "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL bad password expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS bad password is rejected"
