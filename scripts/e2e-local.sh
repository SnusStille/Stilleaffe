#!/usr/bin/env bash
# End-to-end smoke test against a running Label Lab server + mock Supabase.
set -u
BASE="${1:-http://127.0.0.1:3000}"
PASS=0; FAIL=0
STILLE_PW='StilleTest2026!'
check() {
  if [ "$2" = "0" ]; then PASS=$((PASS+1)); echo "  ok   $1"; else FAIL=$((FAIL+1)); echo "  FAIL $1 ${3:-}"; fi
}
cookie_of() {
  curl -s -i -X POST "$BASE/api/login" -H 'content-type: application/json' --data "{\"username\":\"$1\",\"password\":\"$2\"}" | grep -i '^set-cookie: ll_session=' | sed -E 's/^[Ss]et-[Cc]ookie: ll_session=([^;]*).*/\1/' | tr -d '\r'
}
api() {
  local tok="$1" m="$2" p="$3" b="${4:-}"
  if [ -n "$b" ]; then curl -s -X "$m" "$BASE$p" -H "cookie: ll_session=$tok" -H 'content-type: application/json' --data "$b"; else curl -s -X "$m" "$BASE$p" -H "cookie: ll_session=$tok"; fi
}
code() {
  curl -s -o /dev/null -w '%{http_code}' "$BASE$2" -H "cookie: ll_session=$1"
}

echo "== anonymous =="
H=$(curl -s "$BASE/api/health"); echo "$H" | grep -q '"ok":true' && echo "$H" | grep -q '"db":"ok"'; check "health public: ok + db ok, no env leak" $([ $? = 0 ] && ! echo "$H" | grep -q '"env"' && echo 0 || echo 1) "$H"
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/"); check "/ redirects to login" $([ "$C" = "307" ] || [ "$C" = "302" ] && echo 0 || echo 1) "$C"
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/data"); check "/api/data anonymous → 401" $([ "$C" = "401" ] && echo 0 || echo 1) "$C"
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/monthly-goals"); check "/api/monthly-goals anonymous → 401" $([ "$C" = "401" ] && echo 0 || echo 1) "$C"
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/herobase/status"); check "/api/herobase/status anonymous → 401" $([ "$C" = "401" ] && echo 0 || echo 1) "$C"
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/month"); check "/month anonymous → redirect" $([ "$C" = "307" ] || [ "$C" = "302" ] && echo 0 || echo 1) "$C"
R=$(curl -s -X POST "$BASE/api/login" -H 'content-type: application/json' --data '{"username":"affe","password":"nope","role":"manager"}'); echo "$R" | grep -q '"error"'; check "login with role in body cannot authenticate" $(echo "$R" | grep -q '"user"' && echo 1 || echo 0) "$R"
L=$(curl -s "$BASE/login"); echo "$L" | grep -q 'Label Lab'; check "login page renders Label Lab" $?

echo "== deactivated kvist blocked =="
R=$(curl -s -X POST "$BASE/api/login" -H 'content-type: application/json' --data '{"username":"kvist","password":"KvistTest2026!"}'); echo "$R" | grep -q '"error"'; check "kvist login rejected" $(echo "$R" | grep -q '"user"' && echo 1 || echo 0) "$R"

echo "== brute force =="
for i in 1 2 3 4 5 6 7; do R=$(curl -s -X POST "$BASE/api/login" -H 'content-type: application/json' --data '{"username":"intruder","password":"wrong"}'); done
echo "$R" | grep -q 'För många försök'; check "7th wrong attempt is blocked (429 copy)" $?

echo "== login stille =="
RAW=$(curl -s -i -X POST "$BASE/api/login" -H 'content-type: application/json' --data "{\"username\":\"stille\",\"password\":\"$STILLE_PW\"}")
echo "$RAW" | grep -qi 'set-cookie: ll_session='; check "stille password accepted" $?
echo "$RAW" | grep -qi 'HttpOnly'; check "session cookie HttpOnly" $?
echo "$RAW" | grep -qi 'SameSite=lax'; check "session cookie SameSite=Lax" $?
STILLE=$(echo "$RAW" | grep -i '^set-cookie: ll_session=' | sed -E 's/^[Ss]et-[Cc]ookie: ll_session=([^;]*).*/\1/' | tr -d '\r')
D=$(api "$STILLE" GET /api/data)
echo "$D" | grep -q '"username":"stille"'; check "/api/data me=stille" $?
echo "$D" | grep -q '"role":"seller"'; check "stille role = seller" $?
echo "$D" | grep -q '"monthlyGoals"'; check "/api/data includes monthlyGoals" $?
echo "$D" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if not any(t['username']=='kvist' for t in d['team']) else 1)"; check "kvist not in active team list" $?
echo "$D" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if all(e['seller_username']=='stille' for e in d['myEntries']) else 1)"; check "myEntries only stille" $?

echo "== streamlined 6 pages render for stille =="
for p in / /month /stats /team /advent /settings; do C=$(code "$STILLE" "$p"); check "GET $p → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"; done
for p in /goals /history; do C=$(code "$STILLE" "$p"); check "GET $p → redirect" $([ "$C" = "307" ] || [ "$C" = "302" ] && echo 0 || echo 1) "$C"; done
HTML=$(curl -s "$BASE/" -H "cookie: ll_session=$STILLE"); echo "$HTML" | grep -q 'Dashboard'; check "shell renders Dashboard navigation" $?

echo "== entries, monthly goals & herobase permissions =="
R=$(api "$STILLE" POST /api/entries '{"action":"upsert","entry_date":"2026-11-20","sales":5,"tb_sek":2500,"calls":45,"contacts":16,"avg_call_minutes":3.5,"hours":7.5,"brandkollen_sales":2,"konsumentkollen_sales":3}'); echo "$R" | grep -q '"ok":true'; check "seller upsert ok" $?
R=$(api "$STILLE" POST /api/monthly-goals '{"month_key":"2026-11","scope":"team","sales_target":300,"tb_target":120000}'); echo "$R" | grep -q 'Bara chefer'; check "seller cannot set team monthly goal (403)" $?
R=$(api "$STILLE" POST /api/monthly-goals '{"month_key":"2026-11","scope":"personal","sales_target":155,"tb_target":65000,"goal_note":"Fokus"}'); echo "$R" | grep -q '"ok":true'; check "seller can set personal monthly goal" $?
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/herobase/status" -H "cookie: ll_session=$STILLE"); check "seller herobase status → 403" $([ "$C" = "403" ] && echo 0 || echo 1) "$C"

A=$(cookie_of affe 'AffeTest2026!')
[ -n "$A" ]; check "affe login ok" $?
R=$(api "$A" POST /api/entries '{"action":"upsert","entry_date":"2026-11-20","sales":1,"tb_sek":1}'); echo "$R" | grep -q 'Bara säljaren'; check "affe cannot write entries (403)" $?
R=$(api "$A" POST /api/monthly-goals '{"month_key":"2026-12","scope":"team","sales_target":180,"tb_target":80000,"goal_note":"December"}'); echo "$R" | grep -q '"ok":true'; check "affe can set December team goal" $?
MG_NOV=$(api "$A" GET '/api/monthly-goals?month=2026-11')
echo "$MG_NOV" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if d['resolved']['personal']['stille']['sales_target']==155 else 1)"; check "November personal goal remained intact after December goal saved" $?
C=$(code "$A" /api/herobase/status); check "manager /api/herobase/status → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"

F=$(cookie_of fredland 'FredlandTest2026!')
[ -n "$F" ]; check "fredland login ok" $?
R=$(api "$F" POST /api/entries '{"action":"upsert","entry_date":"2026-11-20","sales":1,"tb_sek":1}'); echo "$R" | grep -q 'Bara säljaren'; check "fredland cannot write entries (403)" $?
for p in / /month /stats /team /advent /settings; do C=$(code "$F" "$p"); check "manager GET $p → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"; done

echo "== logout =="
LO=$(curl -s -i -X POST "$BASE/api/logout" -H "cookie: ll_session=$STILLE"); echo "$LO" | grep -qi 'll_session=;'; check "logout clears cookie" $?

echo
echo "PASS=$PASS FAIL=$FAIL"
[ "$FAIL" = "0" ]
