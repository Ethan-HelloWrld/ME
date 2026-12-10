#!/bin/bash
# The gateway lets /api/auth through and requires an access token everywhere else.
# Usage: bash DEE-Go/scripts/test-gateway.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

http_auth() {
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
CUSTOMER_REFRESH="$(printf '%s' "$HTTP_BODY" | json_get refreshToken)"
if [ -z "$TOKEN" ] || [ -z "$CUSTOMER_REFRESH" ]; then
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

register() {
  local email="$1" role="$2" org="$3"
  http POST "$GATEWAY_URL/api/auth/register" "{
    \"email\": \"$email\",
    \"password\": \"secret12\",
    \"fullName\": \"$role Tester\",
    \"role\": \"$role\",
    \"organizationName\": \"$org\"
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL register $role HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
}

register "manager.${STAMP}@deego.test" MANAGER "Manager Co $STAMP"
MANAGER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"
MANAGER_ORG="$(printf '%s' "$HTTP_BODY" | json_get organizationId)"

register "courier.${STAMP}@deego.test" COURIER "Courier Co $STAMP"
COURIER="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"

http_auth POST "$GATEWAY_URL/api/fleet/shifts" "$TOKEN" '{"courierId":999999999,"vehicleId":999999999}'
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL customer shift expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a customer cannot open a shift"

http_auth POST "$GATEWAY_URL/api/fleet/shifts" "$MANAGER" '{"courierId":999999999,"vehicleId":999999999}'
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL manager shift expected the fleet 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a manager reaches fleet and the unknown courier is rejected"

http_auth POST "$GATEWAY_URL/api/ai/plans/999999999/approve" "$TOKEN" '{}'
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL customer approve expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http_auth POST "$GATEWAY_URL/api/ai/plans/999999999/approve" "$COURIER" '{}'
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL courier approve expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a customer and a courier cannot approve a plan"

http_auth POST "$GATEWAY_URL/api/ai/plans/999999999/approve" "$MANAGER" '{}'
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL manager approve expected the plan 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a manager reaches plan approval"

http_auth POST "$GATEWAY_URL/api/shipments" "$MANAGER" "{
  \"organizationId\": 999999999,
  \"senderName\": \"Manager Co\",
  \"senderPhone\": \"555-0100\",
  \"senderAddress\": \"12 Warehouse Rd\",
  \"recipientName\": \"Ben Buyer\",
  \"recipientPhone\": \"555-0199\",
  \"recipientAddress\": \"88 Market St\",
  \"weightKg\": 1.0
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL manager book HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
BOOKED="$(printf '%s' "$HTTP_BODY" | json_get trackingNo)"
if [ "$(printf '%s' "$HTTP_BODY" | json_get organizationId)" != "$MANAGER_ORG" ]; then
  echo "FAIL booking kept the body organization $HTTP_BODY"
  exit 1
fi
echo "PASS booking stores the token organization"

http_auth POST "$GATEWAY_URL/api/shipments/$BOOKED/cancel" "$TOKEN"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL customer cancel expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http_auth PATCH "$GATEWAY_URL/api/shipments/$BOOKED/status" "$TOKEN" '{"status":"DELIVERED"}'
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL customer status change expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a customer cannot change another organization's parcel"

http_auth POST "$GATEWAY_URL/api/shipments/$BOOKED/cancel" "$MANAGER"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL manager cancel HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if [ "$(printf '%s' "$HTTP_BODY" | json_get status)" != "CANCELLED" ]; then
  echo "FAIL manager cancel status $HTTP_BODY"
  exit 1
fi
echo "PASS the owning manager can cancel the parcel"

manager_only() {
  local name="$1" url="$2" body="$3"
  http_auth POST "$url" "$TOKEN" "$body"
  if [ "$HTTP_CODE" != "403" ]; then
    echo "FAIL customer $name expected 403 got $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  http_auth POST "$url" "$COURIER" "$body"
  if [ "$HTTP_CODE" != "403" ]; then
    echo "FAIL courier $name expected 403 got $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  http_auth POST "$url" "$MANAGER" "$body"
  if [ "$HTTP_CODE" != "400" ]; then
    echo "FAIL manager $name expected 400 got $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  echo "PASS $name is manager-only"
}

manager_only warehouse "$GATEWAY_URL/api/warehouse" '{}'
manager_only route "$GATEWAY_URL/api/routes" '{}'
manager_only webhook "$GATEWAY_URL/api/webhooks" '{}'
manager_only notification "$GATEWAY_URL/api/notifications" '{}'
manager_only simulation "$GATEWAY_URL/api/simulations" '{"scriptVersion":"nope"}'
manager_only "day report" "$GATEWAY_URL/api/analytics/days" '{}'

http_auth POST "$GATEWAY_URL/api/simulations/live" "$TOKEN"
if [ "$HTTP_CODE" != "403" ]; then
  echo "FAIL customer live simulation expected 403 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a customer cannot start the live simulation"

http_auth POST "$GATEWAY_URL/api/auth/logout" "$TOKEN" "{\"refreshToken\":\"$CUSTOMER_REFRESH\"}"
if [ "$HTTP_CODE" != "204" ]; then
  echo "FAIL logout HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http_auth GET "$GATEWAY_URL/api/shipments/NO-SUCH" "$TOKEN"
if [ "$HTTP_CODE" != "401" ]; then
  echo "FAIL logged-out access token expected 401 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a logged-out access token is rejected"
