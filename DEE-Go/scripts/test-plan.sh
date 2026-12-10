#!/bin/bash
# Draft a delay plan for an open breakdown, then approve one plan and reject another.
# Usage: bash DEE-Go/scripts/test-plan.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"

open_breakdown() {
  local tag="$1"
  http POST "$USER_URL/auth/register" "{
    \"email\": \"plan.${tag}.${STAMP}@deego.test\",
    \"password\": \"secret12\",
    \"fullName\": \"Plan Tester\",
    \"role\": \"COURIER\",
    \"organizationName\": \"Plan Co ${tag} ${STAMP}\"
  }"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL register HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  local user_id courier_id vehicle_id
  user_id="$(printf '%s' "$HTTP_BODY" | json_get userId)"
  http POST "$FLEET_URL/fleet/couriers" "{\"userId\":$user_id,\"employeeNo\":\"P-${tag}-$STAMP\",\"phone\":\"555-0160\"}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL create courier HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  courier_id="$(printf '%s' "$HTTP_BODY" | json_get id)"
  http POST "$FLEET_URL/fleet/vehicles" "{\"plateNo\":\"DEE-P-${tag}-$STAMP\",\"capacity\":20}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL create vehicle HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  vehicle_id="$(printf '%s' "$HTTP_BODY" | json_get id)"
  http POST "$FLEET_URL/fleet/shifts" "{\"courierId\":$courier_id,\"vehicleId\":$vehicle_id}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL start shift HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  http POST "$FLEET_URL/fleet/delays" "{\"courierId\":$courier_id,\"reason\":\"BREAKDOWN\",\"detail\":\"plan ${tag}\"}"
  if [ "$HTTP_CODE" != "200" ]; then
    echo "FAIL report delay HTTP $HTTP_CODE $HTTP_BODY"
    exit 1
  fi
  printf '%s' "$HTTP_BODY" | json_get id
}

INCIDENT_ID="$(open_breakdown a)"
TRACK_A="DG-PLAN-A-$STAMP"
TRACK_B="DG-PLAN-B-$STAMP"

http POST "$AI_URL/plans" "{\"incidentId\":$INCIDENT_ID,\"reason\":\"BREAKDOWN\",\"trackingNos\":[]}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL empty plan expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an empty stop list is rejected"

http POST "$AI_URL/plans" "{\"incidentId\":$INCIDENT_ID,\"reason\":\"BREAKDOWN\",\"trackingNos\":[\"$TRACK_A\",\"$TRACK_A\"]}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL duplicate tracking expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a repeated tracking number is rejected"

http POST "$AI_URL/plans" "{\"incidentId\":$INCIDENT_ID,\"reason\":\"BREAKDOWN\",\"trackingNos\":[\"$TRACK_A\",\"$TRACK_B\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL create plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
PLAN_ID="$(printf '%s' "$HTTP_BODY" | json_get id)"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
parcels = body.get("rankedParcels") or []
drafts = body.get("draftMessages") or []
ok = (
    body.get("status") == "PENDING"
    and body.get("decidedAt") is None
    and body.get("proposedRouteId") is None
    and len(parcels) == 2
    and parcels[0].get("trackingNo") == sys.argv[1]
    and parcels[0].get("rank") == 1
    and parcels[1].get("trackingNo") == sys.argv[2]
    and len(drafts) == 2
    and sys.argv[1] in (drafts[0].get("body") or "")
)
sys.exit(0 if ok else 1)
' "$TRACK_A" "$TRACK_B"; then
  echo "FAIL plan body $HTTP_BODY"
  exit 1
fi
echo "PASS plan $PLAN_ID is pending"

http POST "$AI_URL/plans" "{\"incidentId\":$INCIDENT_ID,\"reason\":\"TRAFFIC\",\"trackingNos\":[\"$TRACK_B\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL repeat plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
AGAIN="$(printf '%s' "$HTTP_BODY" | json_get id)"
if [ "$AGAIN" != "$PLAN_ID" ]; then
  echo "FAIL open plan expected id $PLAN_ID got $AGAIN"
  exit 1
fi
echo "PASS a second draft returns the open plan"

http GET "$AI_URL/plans/$PLAN_ID"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL get plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS plan can be read back"

http POST "$AI_URL/plans/$PLAN_ID/approve" '{"decidedByUserId":1}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL approve HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("status") == "APPROVED" and body.get("decidedAt") and body.get("decidedByUserId") == 1
sys.exit(0 if ok else 1)
'; then
  echo "FAIL approve body $HTTP_BODY"
  exit 1
fi
echo "PASS plan is approved"

http POST "$AI_URL/plans/$PLAN_ID/reject" '{"decidedByUserId":1}'
if [ "$HTTP_CODE" != "409" ]; then
  echo "FAIL reject after approve expected 409 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS an approved plan cannot be rejected"

OTHER_ID="$(open_breakdown b)"
http POST "$AI_URL/plans" "{\"incidentId\":$OTHER_ID,\"reason\":\"TRAFFIC\",\"trackingNos\":[\"DG-PLAN-C-$STAMP\"]}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL second plan HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
OTHER_PLAN="$(printf '%s' "$HTTP_BODY" | json_get id)"
http POST "$AI_URL/plans/$OTHER_PLAN/reject" '{"decidedByUserId":2,"anotherSuggestion":false}'
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL reject HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
sys.exit(0 if body.get("status") == "REJECTED" and body.get("decidedAt") else 1)
'; then
  echo "FAIL reject body $HTTP_BODY"
  exit 1
fi
echo "PASS plan $OTHER_PLAN is rejected"

http GET "$AI_URL/plans/999999999"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL unknown plan expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS unknown plan is rejected"
