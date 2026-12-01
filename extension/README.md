# StilleAffe Companion — Chrome-tillägg för riktig kundsvarsdetektering

Det här tillägget gör att **Label Lab Radio pausar automatiskt när ett kundsvar kommer in i HeroBase** — inte bara när du byter flik.

## Hur det fungerar

1. `herobase-observer.js` körs på HeroBase-sidorna och läser **enbart flikens titel** — HeroBase visar olästa ärenden som en räknare, t.ex. `(2) HeroBase`. Stigande räknare = nytt kundsvar, noll = allt hanterat.
2. `background.js` vidarebefordrar siffran till öppna StilleAffe-flikar.
3. `stilleaffe-bridge.js` tar emot siffran och skickar den vidare till appen som ett vanligt `window`-meddelande.
4. Label Lab Radio pausar musiken när räknaren > 0 och återställer den när räknaren når 0 — flera samtidiga kundsvar hanteras korrekt eftersom det är **räknaren**, inte enskilda händelser, som styr.

## Privacy och behörigheter

- **Inga extra behörigheter.** Tillägget deklarerar inga `permissions` alls — bara sidmatchning för HeroBase och StilleAffe.
- Läser aldrig sidinnehåll, kunddata, formulär, lösenord eller sessioner.
- Det enda som lämnar HeroBase-fliken är **en siffra** (antal olästa).
- Inget skickas till någon server — all kommunikation sker lokalt i din webbläsare.

## Installation (tar 1 minut)

1. Öppna `chrome://extensions` i Chrome (eller `brave://extensions` / `edge://extensions`).
2. Slå på **Utvecklarläge** (Developer mode) uppe till höger.
3. Klicka **Läsa in okomprimerat** (Load unpacked) och välj mappen `extension/` från det här repot.
4. Klart. Öppna StilleAffe — i Label Lab Radios inställningar står nu *"HeroBase-tillägg: aktivt"*.

## Konfiguration

- **Anpassa StilleAffe-adressen:** om ni använder en egen domän, lägg till den under `content_scripts` → `stilleaffe-bridge.js` → `matches` i `manifest.json`.
- **Om fliktiteln inte visar någon räknare:** sätt `BADGE_SELECTOR` i `herobase-observer.js` till CSS-selektorn för HeroBases oläst-badge (t.ex. `'.unread-count'`). Be någon som kan HeroBase inspektera elementet en gång (F12 → markera badgen → kopiera selektor).

## Begränsningar (ärligt)

- Detektionen bygger på att HeroBase visar antalet olästa i fliktiteln eller en badge. Om HeroBase03 inte gör det behöver `BADGE_SELECTOR` konfigureras — eller en officiell webhook/API från HeroBase.
- "Svarssituationen är över" = räknaren når noll. Om du lämnar ärenden olästa medvetet stannar musiken pausad — sätt i så fall *Återuppta automatiskt* på Av och styr manuellt.
- Volym**sänkning** (i stället för paus) kan inte tillägget heller göra — Spotifys inbäddade spelare saknar volym-API. Det kräver Spotify Premium + Web Playback SDK.

## Avaktivera

Slå av tillägget i `chrome://extensions`, eller stäng av *Automatisk musikhantering* i Label Lab Radio — då styrs inget automatiskt alls.
