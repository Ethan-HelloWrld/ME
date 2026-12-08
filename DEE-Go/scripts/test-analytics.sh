#!/bin/bash
# Record a day's delivery, fleet, and warehouse counts, then replace that day.
# Usage: bash DEE-Go/scripts/test-analytics.sh

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/lib.sh"

STAMP="$(date +%s)"
DAY="$(python3 -c 'import datetime,sys; print((datetime.date(2020,1,1)+datetime.timedelta(days=int(sys.argv[1])%20000)).isoformat())' "$STAMP")"

http GET "$ANALYTICS_URL/analytics/days/$DAY"
if [ "$HTTP_CODE" != "404" ]; then
  echo "FAIL missing day expected 404 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a day with no report is rejected"

http POST "$ANALYTICS_URL/analytics/days" "{
  \"day\": \"$DAY\",
  \"delivery\": {\"delivered\": -1, \"onTime\": 0, \"late\": 0, \"failed\": 0},
  \"fleet\": {\"activeCouriers\": 0, \"stopsCompleted\": 0, \"incidents\": 0},
  \"warehouse\": {\"arrived\": 0, \"sorted\": 0, \"backlogPeak\": 0}
}"
if [ "$HTTP_CODE" != "400" ]; then
  echo "FAIL negative count expected 400 got $HTTP_CODE $HTTP_BODY"
  exit 1
fi
echo "PASS a negative count is rejected"

http POST "$ANALYTICS_URL/analytics/days" "{
  \"day\": \"$DAY\",
  \"delivery\": {\"delivered\": 1, \"onTime\": 1, \"late\": 0, \"failed\": 0},
  \"fleet\": {\"activeCouriers\": 1, \"stopsCompleted\": 0, \"incidents\": 1},
  \"warehouse\": {\"arrived\": 3, \"sorted\": 1, \"backlogPeak\": 1}
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL record day HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = (
    body.get("day") == sys.argv[1]
    and body.get("delivery", {}).get("delivered") == 1
    and body.get("fleet", {}).get("incidents") == 1
    and body.get("warehouse", {}).get("arrived") == 3
)
sys.exit(0 if ok else 1)
' "$DAY"; then
  echo "FAIL report body $HTTP_BODY"
  exit 1
fi
echo "PASS report for $DAY is stored"

http POST "$ANALYTICS_URL/analytics/days" "{
  \"day\": \"$DAY\",
  \"delivery\": {\"delivered\": 4, \"onTime\": 3, \"late\": 1, \"failed\": 0},
  \"fleet\": {\"activeCouriers\": 2, \"stopsCompleted\": 4, \"incidents\": 1},
  \"warehouse\": {\"arrived\": 4, \"sorted\": 4, \"backlogPeak\": 2}
}"
if [ "$HTTP_CODE" != "200" ]; then
  echo "FAIL replace day HTTP $HTTP_CODE $HTTP_BODY"
  exit 1
fi
http GET "$ANALYTICS_URL/analytics/days/$DAY"
if ! printf '%s' "$HTTP_BODY" | python3 -c '
import json, sys
body = json.load(sys.stdin)
ok = body.get("delivery", {}).get("delivered") == 4 and body.get("delivery", {}).get("late") == 1
sys.exit(0 if ok else 1)
'; then
  echo "FAIL replaced report $HTTP_BODY"
  exit 1
fi
echo "PASS recording the same day replaces the counts"
