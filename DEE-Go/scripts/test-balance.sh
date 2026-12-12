#!/bin/bash
# The gateway spreads shipment bookings across both copies.
# Port 8082 stays on the first copy. Nacos must already list both copies.
# Usage: bash DEE-Go/scripts/test-balance.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
EMAIL="balance.${STAMP}@deego.test"

instance_of() {
  local hdr="$1"
  grep -i '^X-Deego-Instance:' "$hdr" | awk '{print $2}' | tr -d '\r' | head -n 1
}

hdr="$(mktemp)"
code="$(curl -sS --max-time 10 -D "$hdr" -o /dev/null -w '%{http_code}' "$SHIP_URL/actuator/health")"
direct="$(instance_of "$hdr")"
rm -f "$hdr"
if [ "$code" != "200" ] || [ "$direct" != "shipment-1" ]; then
  echo "FAIL direct port expected shipment-1 got HTTP $code [$direct]"
  exit 1
fi
echo "PASS port 8082 is the first shipment copy"

NACOS_URL="${NACOS_URL:-http://127.0.0.1:8848}"
if ! curl -fsS --max-time 5 "$NACOS_URL/nacos/v1/console/health/readiness" >/dev/null; then
  echo "FAIL Nacos is not ready at $NACOS_URL"
  exit 1
fi
echo "PASS Nacos is ready"

hosts=0
n=0
while [ "$n" -lt 12 ]; do
  n=$((n + 1))
  list="$(curl -fsS --max-time 5 "$NACOS_URL/nacos/v1/ns/instance/list?serviceName=shipment-service" || true)"
  hosts="$(printf '%s' "$list" | python3 -c 'import json,sys
try:
    print(len(json.load(sys.stdin).get("hosts") or []))
except Exception:
    print(0)')"
  if [ "$hosts" = "2" ]; then
    break
  fi
  sleep 5
done
if [ "$hosts" != "2" ]; then
  echo "FAIL registry lists $hosts shipment copies, expected 2"
  exit 1
fi
echo "PASS the registry lists both shipment copies"

users=0
n=0
while [ "$n" -lt 12 ]; do
  n=$((n + 1))
  list="$(curl -fsS --max-time 5 "$NACOS_URL/nacos/v1/ns/instance/list?serviceName=user-service" || true)"
  users="$(printf '%s' "$list" | python3 -c 'import json,sys
try:
    print(len(json.load(sys.stdin).get("hosts") or []))
except Exception:
    print(0)')"
  if [ "$users" -ge 1 ]; then
    break
  fi
  sleep 5
done
if [ "$users" -lt 1 ]; then
  echo "FAIL registry has no user-service"
  exit 1
fi
echo "PASS the registry lists user-service"

http POST "$GATEWAY_URL/api/auth/register" "{
  \"email\": \"$EMAIL\",
  \"password\": \"secret12\",
  \"fullName\": \"Balance Tester\",
  \"role\": \"MANAGER\",
  \"organizationName\": \"Balance Co $STAMP\"
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
TOKEN="$(printf '%s' "$HTTP_BODY" | json_get accessToken)"

SEEN=""
i=0
while [ "$i" -lt 8 ]; do
  i=$((i + 1))
  hdr="$(mktemp)"
  body="$(mktemp)"
  code="$(curl -sS --max-time 15 -D "$hdr" -o "$body" -w '%{http_code}' \
    -X POST "$GATEWAY_URL/api/shipments" \
    -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' \
    -d "{
      \"organizationId\": 1,
      \"senderName\": \"Balance Co\",
      \"senderAddress\": \"12 Warehouse Rd\",
      \"recipientName\": \"Ada Balance\",
      \"recipientPhone\": \"555-0164\",
      \"recipientAddress\": \"88 Market St\",
      \"weightKg\": 1.0
    }")"
  name="$(instance_of "$hdr")"
  if [ "$code" != "200" ] || [ -z "$name" ]; then
    echo "FAIL book $i HTTP $code instance [$name] $(cat "$body")"
    rm -f "$hdr" "$body"
    exit 1
  fi
  rm -f "$hdr" "$body"
  case " $SEEN " in
    *" $name "*) ;;
    *) SEEN="$SEEN $name" ;;
  esac
done

case " $SEEN " in
  *" shipment-1 "* ) ;;
  *) echo "FAIL gateway never reached shipment-1 ($SEEN)"; exit 1 ;;
esac
case " $SEEN " in
  *" shipment-2 "* ) ;;
  *) echo "FAIL gateway never reached shipment-2 ($SEEN)"; exit 1 ;;
esac
echo "PASS the gateway used both shipment copies:$SEEN"

echo "BALANCE CHECKS PASSED"
