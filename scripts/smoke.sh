#!/usr/bin/env bash
# Smoke test the demo journeys against any API: ./scripts/smoke.sh http://127.0.0.1:3000  (or the AWS ApiUrl)
# Read-only except one Saathi chat. Exits non-zero on the first failing check.
set -euo pipefail
API="${1:?usage: smoke.sh <api base url>}"
tok() { curl -sf "$API/dev/login?role=$1&sub=$2&scopeId=${3:-}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])'; }
check() {  # check <name> <token> <path> [json body]
  local name=$1 t=$2 path=$3 body=${4:-} code
  if [ -n "$body" ]; then
    code=$(curl -s -o /tmp/smoke.out -w '%{http_code}' -m 60 -H "Authorization: Bearer $t" -H 'content-type: application/json' -d "$body" "$API$path")
  else
    code=$(curl -s -o /tmp/smoke.out -w '%{http_code}' -m 60 -H "Authorization: Bearer $t" "$API$path")
  fi
  if [ "$code" != 200 ]; then echo "FAIL $code $name $path: $(head -c 300 /tmp/smoke.out)"; exit 1; fi
  echo "ok   $name"
}
check health "" /health
C=$(tok citizen demo-sunita); H=$(tok hospital_staff staff-UP-KNP-H01 UP-KNP-H01); D=$(tok district_officer officer-UP-KNP UP-KNP)
check "citizen household"    "$C" /households/me
check "citizen risk"         "$C" "/households/HH-SUNITA/risk?lang=en"
check "citizen care access"  "$C" /households/HH-SUNITA/care-access
check "citizen advice"       "$C" "/households/HH-SUNITA/advice?lang=en"
check "hospitals list"       "$C" "/hospitals?districtId=UP-KNP"
check "saathi chat"          "$C" /saathi/chat '{"text":"Is it safe for Ramesh to walk tomorrow morning?","lang":"en"}'
check "hospital snapshot"    "$H" /hospitals/UP-KNP-H01/snapshot
check "hospital forecast"    "$H" "/forecast/hospitals/UP-KNP-H01?days=7"
check "hospital catchment"   "$H" /hospitals/UP-KNP-H01/catchment
check "hospital sos inbox"   "$H" /hospitals/UP-KNP-H01/sos
check "district overview"    "$D" /district/UP-KNP/overview
check "district forecast"    "$D" "/forecast/districts/UP-KNP?days=7"
check "district trend"       "$D" /districts/UP-KNP/trend
check "time machine events"  "$C" /replay/events
echo "smoke: all ok"
