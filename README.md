# LABEL LAB · Sales Performance

Privat säljuppföljning och performance-studio för Label Lab (partner till ViPo Säkerhetstjänster).
Next.js 15 + Supabase + Recharts, tre aktiva konton (`stille` säljare, `affe` & `fredland` chefer) med
rollbaserad åtkomst, registrering per dag (inklusive valfria samtalsmått: samtal, kontakter, snitt samtalstid),
produktuppdelning (Brandkollen / Konsumentkollen / Bolagskollen), interaktiva tidsperioder (`Dag`, `Vecka`, `Månad`,
`Kvartal`, `År`, `Anpassad`), månadsöversikt med takt och prognos, Vipo Playbook, AI-coach (`claude-sonnet-5-5`)
och en högkontrast obsidian-design.

## Snabbstart lokalt (Node.js 22.x)

1. `npm install`
2. Kopiera `.env.example` till `.env.local` och fyll i variablerna.
3. Kör SQL-migreringarna i Supabase Dashboard → SQL Editor:
   - ny, tom databas: `supabase/schema.sql`
   - befintlig databas (senaste): `supabase/migrations/20261130030000_smart_goal_planned_hours.sql` (`planned_hours` för `user_goals` & `monthly_goals`) samt tidigare migreringar i `supabase/migrations/` inbördes ordning (alla idempotenta)
4. `npm run dev` → http://localhost:3000

Utan Supabase? `npm run build && node scripts/local-server.mjs` startar appen mot en in-memory
mock (`scripts/mock-supabase.mjs`) med testdata och testlösenord (se `scripts/e2e-local.sh`).

## Konton och roller

| Användarnamn | Roll | Miljövariabel (Vercel Secret) |
| --- | --- | --- |
| `stille` | säljare | `STILLE_PASSWORD` (äldre `SELLER_PASSWORD` fungerar under övergången) |
| `affe` | chef | `AFFE_PASSWORD` (äldre `MANAGER_PASSWORD`) |
| `fredland` | chef – exakt samma rättigheter och vyer som Affe | `FREDLAND_PASSWORD` |

- Tidigare konto `kvist` är permanent avaktiverat i kod och databas (all historik bevaras).
- Rollen hämtas från `app_users` på servern. Det finns ingen rollväljare och klienten kan inte påverka den.
- Lösenord lagras **endast** som scrypt-hashar i Vercel Secrets: `npm run hash-password "lösenord"`.
  Formatet `scrypt:N:r:p:salt:hash` innehåller inga `$` och är säkert i `.env.local`.
- Sessionen är en HMAC-signerad HttpOnly-cookie (`ll_session`, SameSite=Lax, Secure i produktion, 12 h).
  Inloggningar begränsas till 6 fel per användare/IP per 10 minuter.
- Chefer ser hela teamet, kan justera mål i Chefspanelen (`/admin`) och läsa allt — men bara säljaren själv kan registrera affärer.

## Miljövariabler (Vercel → Settings → Environment Variables)

| Variabel | Beskrivning |
| --- | --- |
| `STILLE_PASSWORD`, `AFFE_PASSWORD`, `FREDLAND_PASSWORD` | scrypt-hashar, en per konto |
| `SESSION_SECRET` | ≥ 32 slumpmässiga tecken (`openssl rand -hex 32`) |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` (eller legacy `SUPABASE_SERVICE_ROLE_KEY` med role=service_role) |
| `ANTHROPIC_API_KEY` | valfri – AI-coachen är av utan nyckel |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` |
| `LL_TEST_CLOCK` | **endast lokal utveckling/E2E** — sätt till `1` för att låta servern läsa `x-ll-test-now`-headern (simulerad tid). Ska **aldrig** sättas i produktion; utan den ignoreras headern helt och serverns riktiga klocka gäller. |

## Final Polish 2.0 — nya regler & datakällor

**Julkalendern = Stilles individuella dagskälla.** Dashboards "Dagens mål/prestation/säljtakt" hämtas
alltid från dagens lucka i `daily_missions` (arbetstid, avtalsmål, fokus) — inga hårdkodade dagsmål.

**Kvällsgate för nästa lucka (server-side, ej kringgårbar).** För att låsa upp nästa arbetsdags lucka krävs BÅDA:
1. Dagens siffror är registrerade & sparade (verifieras mot `sales_entries`-raden för dagen), OCH
2. Klockan är ≥ 20:00 Europe/Stockholm.
Klientens klocka används aldrig. Reload återställer inget. Framtida luckor bortom nästa arbetsdag är alltid låsta (man kan inte hoppa över luckor). Saknas registrering visas en tydlig förklaring i UI:t.

**Teamets gemensamma mål = 100 avtal/månad (separat mått).** `lib/team-goal.ts` fördelar målet exakt på
månadens arbetsdagar (mån–fre minus svenska helgdagar som julafton/juldagen/nyårsafton) med kumulativ
avrundning så att dags- och veckomål alltid summerar till exakt 100 (aldrig 99/101). Explicit `monthly_goals`-rad
med `scope='team'` vinner över standardmålet. Teamets mål blandas aldrig ihop med Stilles personliga mål.
Samma `buildTeamGoalStatus` används av Dashboard, Team, Chatt & `/api/data.teamGoalStatus` — en enda datakälla.

**Coach (AI).** Sidan `/ai-coach` är återställd (nav: **Coach**) med återanvänd design-CSS, SSE-streaming,
trådade chattar och befintlig datainhämtning (`loadVerifiedAiCoachContext`). Ingen WebGL — orben är ren CSS.

Service-nyckeln används bara på servern. RLS är aktiverat, `anon`/`authenticated` har inga rättigheter,
och varje API-route kontrollerar session + roll + identitet på servern.

## Datamodell

`app_users` · `user_goals` · `sales_entries` (unik per `seller_username + entry_date`, valfria fält
`calls`, `contacts`, `avg_call_minutes`, `hours`, samt produktfält `brandkollen_*` / `konsumentkollen_*` / `bolagskollen_*`) ·
`comments` · `activity_log` · `sales_audit` · `achievements` · `guide_overrides` · `app_settings` ·
`missions` · `playbook_entries` · `december_config` · `advent_progress` · `advent_overrides` ·
`daily_missions` (Julkalendern) · `mission_audit_log` · `mission_email_logs` ·
`ai_coach_threads` · `ai_coach_messages` · `team_chat_messages` · `team_chat_reads`.

Regler som koden och testerna garanterar:

- En dag **utan** registrering är aldrig noll. En registrerad dag med 0 sälj är en riktig nolla.
- Ologgade aktivitetsfält (`calls`, `contacts`, `avg_call_minutes`, `hours`) visas som `—` ("Ej loggat ännu"), aldrig som påhittade nollor.
- Prognos visas först med ≥ 5 registrerade arbetsdagar och ≥ 70 % täckning av passerade arbetsdagar.
- Periodjämförelser (vecka, månad, kvartal, år) för pågående period använder exakt samma förflutna tidsfönster föregående period.
- Endast säljare rankas. Chefer syns i tabeller men inte i rankingen.
- Alla datum beräknas i `Europe/Stockholm` med svenska helgdagar.

## Kvalitet

```bash
npm ci             # reproducerbar installation från package-lock.json
npm audit --audit-level=moderate  # dependency-granskning (0 kända sårbarheter vid senaste kontroll)
npm run typecheck  # tsc --noEmit
npm test           # 354 tester (47 sviter): beräkningar, behörigheter, mål, AI, chat, arbetsyta & UI
npm run build      # optimerad produktionsbuild
bash scripts/e2e-local.sh  # 102 smoke-tester mot lokal server + mock: inloggning, rollskydd, Julkalendern, Chat, AI Coach, mål & flöden
```

`/api/health` visar liveness publikt (`ok`, `db`, `v`) och miljö/tabellstatus endast för chefer.

## Experience Engine & Kontinuerlig Evolution

- **Globalt Kommandocenter & Ask AI i Topbar (`⌘K` / `A`)**: Snabb åtkomst till verifierad AI-analys (`Ask Label Lab`), sidhopp och åtgärder utan flytande overlay-knappar över innehållet.
- **Focus Mode (`F` / Dashboard)**: Distraktionsfri arbetsstation med samtalsblock-timer, timnormaliserad dagstakt och live snitt-TB.
- **Sales Radar (`/radar`)**: Rollmedveten intelligens med `Command Center`, `Ask Label Lab`, `Team Digital Twin` (chefsverktyg), `Day Replay`, `Anomaly Detector`, `Revenue Impact` och `CRM & Ops Suite`, med progressiv detaljvisning för lugnare överblick.
- **Label Lab Radio (`M`)**: En enda beständig Spotify-docka med officiell spellista som automatiskt pausar/döljs på `/motivation`.

## Spelguide och produktfakta

`lib/guide/content.ts` innehåller manuset för Brandkollen och Konsumentkollen med öppning, behovsanalys,
presentation, fördelar, avslut, 22 invändningar med egna rubriker, konkurrens, loop och FAQ. Chefer kan
redigera avsnitt (sparas i `guide_overrides` med upphovsperson och tid). Varje avsnitt är märkt
*Officiell produktinformation*, *Internt säljargument* eller **Kontrollera med ledning**. Priser och
jämförelser (UC, Mysafety, Verisure m.fl.) är alltid *Kontrollera med ledning* tills ledningen godkänt dem.
Aldrig löften om polisutryckning, myndighet eller garanterat skydd.

## Deployflöde

1. Push till feature-branch → Vercel Preview (sätt Secrets i Vercel innan preview-test).
2. Kör SQL-migreringen i Supabase (den är upprepningsbar).
3. Verifiera alla fyra inloggningar och vyerna i preview.
4. Först efter godkännande: merga till `main` (produktion).
