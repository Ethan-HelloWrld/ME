#!/bin/bash
# The stored label path returns a one-page PDF for the caller's organization.
# Usage: bash DEE-Go/scripts/test-label.sh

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

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"label.a.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Label Tester\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Label A $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TOKEN="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"

http_auth POST "$GATEWAY_URL/partner/v1/shipments" "$TOKEN" "{
  \"senderName\": \"Label Co\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ada Label\",
  \"recipientPhone\": \"555-0164\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.5
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL book HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TRACKING="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
LABEL="$(printf '%s' "$HTTP_BODY" | json_get labelUrl)"
if [ "$LABEL" != "/labels/${TRACKING}.pdf" ]; then
  echo "FAIL label path $LABEL"
  exit 1
fi

http GET "$GATEWAY_URL$LABEL"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL missing token expected 401 got $HTTP_CODE"
  exit 1
fi
echo "PASS a label without a token is rejected"

hdr="$(mktemp)"
pdf="$(mktemp)"
code="$(curl -sS --max-time 15 -D "$hdr" -o "$pdf" -w '%{http_code}' \
  -H "Authorization: Bearer $TOKEN" "$GATEWAY_URL$LABEL")"
ctype="$(grep -i '^Content-Type:' "$hdr" | awk '{print $2}' | tr -d '\r' | head -n 1)"
rm -f "$hdr"
magic="$(head -c 4 "$pdf")"
case "$ctype" in
  application/pdf|application/pdf\;*) pdf_type=yes ;;
  *) pdf_type=no ;;
esac
if [ "$code" != "200" ] || [ "$pdf_type" != "yes" ] || [ "$magic" != "%PDF" ]; then
  echo "FAIL label HTTP $code type [$ctype] magic [$magic]"
  rm -f "$pdf"
  exit 1
fi
if ! grep -a -q "$TRACKING" "$pdf" || ! grep -a -q "Ada Label" "$pdf" || ! grep -a -q "1.5 kg" "$pdf"; then
  echo "FAIL label is missing the parcel fields"
  rm -f "$pdf"
  exit 1
fi
rm -f "$pdf"
echo "PASS the label path returns the parcel PDF"

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"label.b.${STAMP}@deego.test\",
  \"password\": \"secret12\",
  \"fullName\": \"Other Label\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Label B $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
http_auth GET "$GATEWAY_URL$LABEL" "$OTHER"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL other organization expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS another organization is refused"

http_auth GET "$GATEWAY_URL/labels/NO-SUCH.pdf" "$TOKEN"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL missing label expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a missing label is not found"
