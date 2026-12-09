# Shared helpers for the DEE-Go check scripts. Source this file; do not run it.

GATEWAY_URL="${GATEWAY_URL:-http://localhost:8080}"
USER_URL="${USER_URL:-http://localhost:8081}"
SHIP_URL="${SHIP_URL:-http://localhost:8082}"
TRACK_URL="${TRACK_URL:-http://localhost:8083}"
WH_URL="${WH_URL:-http://localhost:8084}"
FLEET_URL="${FLEET_URL:-http://localhost:8085}"
ROUTE_URL="${ROUTE_URL:-http://localhost:8086}"
NOTIFY_URL="${NOTIFY_URL:-http://localhost:8087}"
AI_URL="${AI_URL:-http://localhost:8088}"
ANALYTICS_URL="${ANALYTICS_URL:-http://localhost:8089}"
SIM_URL="${SIM_URL:-http://localhost:8090}"

json_get() {
  python3 -c 'import json,sys; print(json.load(sys.stdin)[sys.argv[1]])' "$1"
}

http() {
  local method="$1" url="$2" body="${3:-}"
  local tmp status=0
  tmp="$(mktemp)"
  HTTP_CODE="000"
  HTTP_BODY=""
  if [ -n "$body" ]; then
    HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url" \
      -H 'Content-Type: application/json' -d "$body")" || status=$?
  else
    HTTP_CODE="$(curl -sS --max-time 10 -o "$tmp" -w '%{http_code}' -X "$method" "$url")" || status=$?
  fi
  HTTP_BODY="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$status"
}
