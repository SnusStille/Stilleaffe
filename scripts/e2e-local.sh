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
L=$(curl -s "$BASE/login"); echo "$L" | grep -q 'StilleAffe'; check "login page renders StilleAffe" $?
echo "$L" | grep -q 'Fredland' && echo "$L" | grep -q 'Stille' && echo "$L" | grep -q 'Andreen' && ! echo "$L" | grep -q 'id="username"'; check "login renders click-only Fredland/Stille/Andreen account selectors without typed username field" $?
echo "$L" | grep -q 'https://www.stillebooking.se/integritetspolicy' && echo "$L" | grep -q 'Cookie-inställningar' && echo "$L" | grep -q 'https://stilledev.se/'; check "login footer renders policy, cookie settings & Stilledev attribution" $?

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
echo "$D" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if any(t['username']=='affe' and t['display_name']=='Andreen' for t in d['team']) else 1)"; check "affe displays as Andreen in /api/data team list" $?
echo "$D" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if not any(t['username']=='kvist' for t in d['team']) else 1)"; check "kvist not in active team list" $?
echo "$D" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if all(e['seller_username']=='stille' for e in d['myEntries']) else 1)"; check "myEntries only stille" $?

echo "== Platinum 13 pages render for stille (plus /mission redirect & /ai-coach Coach page) =="
for p in / /radar /month /goals /stats /history /motivation /team /team/stats /team/chat /tools /strategies /advent /settings; do C=$(code "$STILLE" "$p"); check "GET $p → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"; done
C=$(code "$STILLE" /mission); check "GET /mission → redirect" $([ "$C" = "307" ] || [ "$C" = "302" ] && echo 0 || echo 1) "$C"
C=$(code "$STILLE" /ai-coach); check "GET /ai-coach (Coach) → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"

echo "== Julkalendern RBAC, Kvällsgate (20:00 + sparade siffror), Click-to-Open & Cron Security =="
# 1) Utan registrerade siffror är nästa lucka maskerad — tydlig gate-data exponeras
DM_S=$(api "$STILLE" GET /api/advent)
echo "$DM_S" | python3 -c "import json,sys; d=json.load(sys.stdin); m=d.get('missionData',{}); nd=m.get('nextDoor') or {}; sys.exit(0 if m.get('viewerRole')=='seller' and m.get('admin') is None and nd.get('unlocked') is False and nd.get('entryRegistered') is False else 1)"; check "Seller /api/advent: next door locked without saved entry" $?
# 2) Öppningsförsök utan registrering nekas med tydlig förklaring
PDATE=$(echo "$DM_S" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('missionData',{}).get('primaryDate',''))")
DM_BLOCKED=$(api "$STILLE" POST /api/advent "{\"action\":\"open_mission\",\"missionDate\":\"$PDATE\"}")
echo "$DM_BLOCKED" | grep -q 'Registrera'; check "Open blocked without registration (clear reason)" $? "$DM_BLOCKED"
# 3) Registrera dagens siffror → sedan simulerad tid 21:00 (LL_TEST_CLOCK) → lucka öppnas direkt
TODAY=$(date +%F)
ENT=$(api "$STILLE" POST /api/entries "{\"action\":\"upsert\",\"entry_date\":\"$TODAY\",\"sales\":4,\"tb_sek\":2000,\"calls\":40,\"hours\":6}")
echo "$ENT" | grep -q '"ok":true'; check "Register today's sales ok" $? "$ENT"
DM_EVENING=$(curl -s "$BASE/api/advent" -H "cookie: ll_session=$STILLE" -H "x-ll-test-now: ${TODAY}T21:00:00+01:00")
echo "$DM_EVENING" | python3 -c "import json,sys; d=json.load(sys.stdin); m=d.get('missionData',{}); nd=m.get('nextDoor') or {}; sys.exit(0 if nd.get('unlocked') is True and nd.get('entryRegistered') is True and nd.get('timeReached') is True and m.get('primaryMission',{}).get('revealed') is True else 1)"; check "At 21:00 with saved entry next door is revealed & unlocked" $?
DM_OPEN=$(curl -s -X POST "$BASE/api/advent" -H "cookie: ll_session=$STILLE" -H 'content-type: application/json' -H "x-ll-test-now: ${TODAY}T21:00:00+01:00" --data "{\"action\":\"open_mission\",\"missionDate\":\"$PDATE\"}")
echo "$DM_OPEN" | grep -q '"ok":true'; check "Seller can open tomorrow Julkalender door (open_mission)" $? "$DM_OPEN"
DM_S2=$(curl -s "$BASE/api/advent" -H "cookie: ll_session=$STILLE" -H "x-ll-test-now: ${TODAY}T21:00:00+01:00")
echo "$DM_S2" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if d.get('missionData',{}).get('primaryMission',{}).get('openedBySellerAt') else 1)"; check "Julkalendern openedBySellerAt persists on reload" $?
DM_S_EDIT=$(api "$STILLE" POST /api/advent '{"action":"update_mission","missionDate":"2026-12-03","workHours":5,"salesTarget":3,"focusKey":"avslut"}')
echo "$DM_S_EDIT" | grep -q 'Endast chefer'; check "Seller cannot modify Julkalendern (403)" $?
STILLE_MAIL=$(api "$STILLE" PATCH /api/settings '{"username":"stille","email":"stille@stilledev.se"}')
echo "$STILLE_MAIL" | grep -q '"email":"stille@stilledev.se"'; check "Seller can save own 10:00 morning email in /api/settings" $?
STILLE_MAIL_FORBID=$(curl -s -o /dev/null -w '%{http_code}' -X PATCH "$BASE/api/settings" -H "cookie: ll_session=$STILLE" -H 'content-type: application/json' --data '{"username":"affe","email":"hack@stilledev.se"}')
check "Seller cannot edit Andreen email in /api/settings → 403" $([ "$STILLE_MAIL_FORBID" = "403" ] && echo 0 || echo 1) "$STILLE_MAIL_FORBID"
DM_S3=$(api "$STILLE" GET /api/advent)
echo "$DM_S3" | grep -q '"viewerEmail":"stille@stilledev.se"'; check "Seller /api/advent reflects saved viewerEmail" $?
CRON_ANON=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/missions/cron")
check "POST /api/missions/cron without secret → 401" $([ "$CRON_ANON" = "401" ] && echo 0 || echo 1) "$CRON_ANON"
HTML=$(curl -s "$BASE/" -H "cookie: ll_session=$STILLE")
echo "$HTML" | grep -q 'ÖVERSIKT' && echo "$HTML" | grep -q 'PERSONLIGT' && echo "$HTML" | grep -q 'TEAM' && echo "$HTML" | grep -q 'VERKTYG' && echo "$HTML" | grep -q 'KONTO'; check "shell renders 5-group ÖVERSIKT, PERSONLIGT, TEAM, VERKTYG and KONTO sections" $?
echo "$HTML" | grep -q 'https://www.stillebooking.se/integritetspolicy' && echo "$HTML" | grep -q 'Cookie-inställningar' && echo "$HTML" | grep -q 'https://stilledev.se/'; check "app footer renders policy, cookie settings & Stilledev attribution" $?
! echo "$HTML" | grep -q 'll-radio-dock'; check "Label Lab Radio dock is hidden on / before music starts in /motivation" $?
MOT_HTML=$(curl -s "$BASE/motivation" -H "cookie: ll_session=$STILLE")
echo "$MOT_HTML" | grep -q 'Spela Label Lab Radio'; check "/motivation renders dedicated Label Lab Radio launcher" $?
RADAR_HTML=$(curl -s "$BASE/radar" -H "cookie: ll_session=$STILLE")
echo "$RADAR_HTML" | grep -q '/_next/static/chunks/' && ! echo "$RADAR_HTML" | grep -q 'Application error'; check "/radar SSR renders clean app shell without runtime error" $?
for v in simulator planner twin replay impact ops; do C=$(code "$STILLE" "/tools?tool=$v"); check "GET /tools?tool=$v → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"; done

echo "== Daily Focus, Team Chat, AI Coach & Password Change (Supabase Auth) =="
R=$(api "$STILLE" POST /api/daily-focus '{"sales_target":8,"tb_target":3600,"goal_text":"Nå 8 starka avslut","focus_area":"Avslutsfrekvens"}')
echo "$R" | grep -q '"ok":true' && echo "$R" | grep -q 'Avslutsfrekvens'; check "Daily Focus saved once for today" $?

CHAT_SEND=$(api "$STILLE" POST /api/chat '{"action":"send","body":"Kör hårt idag laget!"}')
echo "$CHAT_SEND" | grep -q '"ok":true'; check "Team Chat send ok" $?
MSG_ID=$(echo "$CHAT_SEND" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('message',{}).get('id',0))")
CHAT_REACT=$(api "$STILLE" POST /api/chat "{\"action\":\"react\",\"message_id\":$MSG_ID,\"emoji\":\"🔥\"}")
echo "$CHAT_REACT" | grep -q '"ok":true'; check "Team Chat emoji reaction ok" $?
CHAT_PIN=$(api "$STILLE" POST /api/chat "{\"action\":\"pin\",\"message_id\":$MSG_ID}")
echo "$CHAT_PIN" | grep -q '"ok":true' && echo "$CHAT_PIN" | grep -q "$MSG_ID"; check "Team Chat pin message ok" $?
CHAT_ANON=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/chat")
check "Team Chat anonymous → 401" $([ "$CHAT_ANON" = "401" ] && echo 0 || echo 1) "$CHAT_ANON"

AI_GET=$(api "$STILLE" GET /api/ai-coach)
echo "$AI_GET" | grep -q '"provider":"Anthropic Claude"'; check "AI Coach GET reports Anthropic Claude provider" $?
echo "$AI_GET" | grep -q '"connected":false' && echo "$AI_GET" | grep -q '"model":null'; check "AI Coach GET reports honest disconnected state when API key is absent" $?
AI_THREADS_ANON=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/ai-coach/threads")
check "AI Coach threads anonymous → 401" $([ "$AI_THREADS_ANON" = "401" ] && echo 0 || echo 1) "$AI_THREADS_ANON"
AI_THREAD_CREATE=$(api "$STILLE" POST /api/ai-coach/threads '{"threadId":"thread-e2e-1","title":"E2E Tråd"}')
echo "$AI_THREAD_CREATE" | grep -q '"ok":true'; check "AI Coach thread creation ok" $?
AI_RES=$(curl -s -o /tmp/ai.json -w '%{http_code}' -X POST "$BASE/api/ai-coach" -H "cookie: ll_session=$STILLE" -H 'content-type: application/json' --data '{"prompt":"Analysera min månad"}')
check "AI Coach returns honest 503 when ANTHROPIC_API_KEY is absent locally" $([ "$AI_RES" = "503" ] && grep -q '"connected":false' /tmp/ai.json && echo 0 || echo 1) "$AI_RES"

PW_CHANGE=$(api "$STILLE" POST /api/account/password '{"currentPassword":"StilleTest2026!","newPassword":"PlatinumNew2026!","confirmPassword":"PlatinumNew2026!"}')
echo "$PW_CHANGE" | grep -q '"ok":true'; check "Password change via Supabase Auth ok" $?
OLD_FAIL=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/login" -H 'content-type: application/json' --data '{"username":"stille","password":"StilleTest2026!"}')
check "Old password rejected after Supabase Auth change" $([ "$OLD_FAIL" = "401" ] && echo 0 || echo 1) "$OLD_FAIL"
NEW_OK=$(cookie_of stille 'PlatinumNew2026!')
[ -n "$NEW_OK" ]; check "New password login via Supabase Auth ok" $?
PW_RESTORE=$(api "$NEW_OK" POST /api/account/password '{"currentPassword":"PlatinumNew2026!","newPassword":"StilleTest2026!","confirmPassword":"StilleTest2026!"}')
echo "$PW_RESTORE" | grep -q '"ok":true'; check "Password restore ok" $?
STILLE="$NEW_OK"

echo "== entries, monthly goals & herobase permissions =="
R=$(api "$STILLE" POST /api/entries '{"action":"upsert","entry_date":"2026-11-20","sales":5,"tb_sek":2500,"calls":45,"contacts":16,"avg_call_minutes":3.5,"hours":7.5,"brandkollen_sales":2,"konsumentkollen_sales":3}'); echo "$R" | grep -q '"ok":true'; check "seller upsert ok" $?
R=$(api "$STILLE" POST /api/monthly-goals '{"month_key":"2026-11","scope":"team","sales_target":300,"tb_target":120000}'); echo "$R" | grep -q 'Bara chefer'; check "seller cannot set team monthly goal (403)" $?
R=$(api "$STILLE" POST /api/monthly-goals '{"month_key":"2026-11","scope":"personal","sales_target":155,"tb_target":65000,"planned_hours":120,"goal_note":"Fokus"}'); echo "$R" | grep -q '"ok":true' && echo "$R" | grep -q '"planned_hours":120'; check "seller can set personal monthly goal with planned_hours" $?
RG=$(api "$STILLE" POST /api/goals '{"daily_sales":8,"daily_tb":3500,"weekly_sales":40,"weekly_tb":17500,"monthly_sales":155,"monthly_tb":65000}'); echo "$RG" | grep -q '"ok":true'; check "seller can set day/week/month goals on /api/goals" $?
C=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/herobase/status" -H "cookie: ll_session=$STILLE"); check "seller herobase status → 403" $([ "$C" = "403" ] && echo 0 || echo 1) "$C"

A=$(cookie_of affe 'AffeTest2026!')
[ -n "$A" ]; check "affe login ok" $?
AFFE_MAIL=$(api "$A" POST /api/advent '{"action":"save_recipient_email","username":"affe","email":"andreen@stilledev.se"}')
echo "$AFFE_MAIL" | grep -q '"email":"andreen@stilledev.se"'; check "Manager can save Andreen email via /api/advent" $?
DM_M=$(api "$A" GET /api/advent)
echo "$DM_M" | python3 -c "import json,sys; d=json.load(sys.stdin); adm=d.get('missionData',{}).get('admin',{}); sys.exit(0 if adm.get('andreenEmail')=='andreen@stilledev.se' and adm.get('stilleEmail')=='stille@stilledev.se' else 1)"; check "Manager /api/advent exposes both andreenEmail and stilleEmail" $?
R=$(api "$A" POST /api/entries '{"action":"upsert","entry_date":"2026-11-20","sales":1,"tb_sek":1}'); echo "$R" | grep -q 'Bara säljaren'; check "affe cannot write entries (403)" $?
R=$(api "$A" POST /api/monthly-goals '{"month_key":"2026-12","scope":"team","sales_target":180,"tb_target":80000,"goal_note":"December"}'); echo "$R" | grep -q '"ok":true'; check "affe can set December team goal" $?
MG_NOV=$(api "$A" GET '/api/monthly-goals?month=2026-11')
echo "$MG_NOV" | python3 -c "import json,sys; d=json.load(sys.stdin); sys.exit(0 if d['resolved']['personal']['stille']['sales_target']==155 else 1)"; check "November personal goal remained intact after December goal saved" $?
C=$(code "$A" /api/herobase/status); check "manager /api/herobase/status → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"

F=$(cookie_of fredland 'FredlandTest2026!')
[ -n "$F" ]; check "fredland login ok" $?
R=$(api "$F" POST /api/entries '{"action":"upsert","entry_date":"2026-11-20","sales":1,"tb_sek":1}'); echo "$R" | grep -q 'Bara säljaren'; check "fredland cannot write entries (403)" $?
for p in / /radar /month /stats /history /motivation /team /team/stats /team/chat /tools /strategies /advent /settings; do C=$(code "$F" "$p"); check "manager GET $p → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"; done
C=$(code "$F" /ai-coach); check "manager GET /ai-coach (Coach) → 200" $([ "$C" = "200" ] && echo 0 || echo 1) "$C"

echo "== logout =="
LO=$(curl -s -i -X POST "$BASE/api/logout" -H "cookie: ll_session=$STILLE"); echo "$LO" | grep -qi 'll_session=;'; check "logout clears cookie" $?

echo
echo "PASS=$PASS FAIL=$FAIL"
[ "$FAIL" = "0" ]
