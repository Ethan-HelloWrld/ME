#!/bin/bash
# Public register stores an unverified owner and rejects a bad verification code.
# The code itself stays in the email until SES is configured.
# Usage: bash DEE-Go/scripts/test-verify.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="verify.${STAMP}@deego.test"

http POST "$USER_URL/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Verify Owner\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Verify Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("emailVerified") is False and "token" not in body else 1)
'; then
  echo "FAIL register should be unverified $HTTP_BODY"
  exit 1
fi
echo "PASS register leaves the email unverified"

http POST "$USER_URL/auth/verify" "{\"token\":\"not-a-verification-code\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL bad verification expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$USER_URL/auth/verify" "{\"token\":\"\"}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL blank verification expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a bad verification code is rejected"

http POST "$USER_URL/auth/verify/resend" "{\"email\":\"nobody.${STAMP}@deego.test\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL unknown resend expected 200 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http POST "$USER_URL/auth/verify/resend" "{\"email\":\"$EMAIL\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL resend HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS resend accepts a known and an unknown email"

http POST "$USER_URL/auth/login" "{\"email\":\"$EMAIL\",\"password\":\"secret12\"}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL login HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("emailVerified") is False else 1)
'; then
  echo "FAIL login verification flag $HTTP_BODY"
  exit 1
fi
echo "PASS login still works before the email is verified"
