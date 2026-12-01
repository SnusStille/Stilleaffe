/* StilleAffe Companion — observatör på HeroBase-sidan.
 *
 * STRATEGI (avsiktligt defensiv):
 * HeroBase visar olästa ärenden som en räknare i flikens titel, t.ex.
 * "(3) HeroBase". Vi övervakar ENBART document.title — vi läser aldrig
 * sidans innehåll, formulär eller kunddata. En stigande räknare betyder
 * "nytt kundsvar", räknare på noll betyder "allt hanterat".
 *
 * Valfri extra källa: om din HeroBase-vy har en egen oläst-badge kan du
 * peka ut den med BADGE_SELECTOR nedan. Lämna null annars.
 *
 * Inget annat än en siffra lämnar sidan — inga kunduppgifter, inga
 * lösenord, ingen session.
 */

// Valfritt: CSS-selektor till HeroBases oläst-badge, t.ex. '.unread-count'.
// Lämnas null → endast fliktiteln används.
const BADGE_SELECTOR = null;

function parseUnread(text) {
  if (!text) return 0;
  const m = String(text).match(/^\s*\((\d+)\)/);
  return m ? parseInt(m[1], 10) : 0;
}

let lastSent = -1;

function send(count) {
  if (count === lastSent) return;
  lastSent = count;
  try {
    chrome.runtime.sendMessage({ type: 'herobase-unread', count });
  } catch {
    /* tillägget omladdat — nästa ändring skickar igen */
  }
}

function readBadgeCount() {
  if (!BADGE_SELECTOR) return null;
  const el = document.querySelector(BADGE_SELECTOR);
  if (!el) return null;
  const n = parseInt(el.textContent || '', 10);
  return Number.isFinite(n) ? n : 0;
}

function check() {
  const badge = readBadgeCount();
  send(badge !== null ? badge : parseUnread(document.title));
}

// Fliktiteln uppdateras av HeroBase utan sidomladdning → MutationObserver på <title>
const titleEl = document.querySelector('title');
if (titleEl) {
  new MutationObserver(check).observe(titleEl, { childList: true, characterData: true, subtree: true });
}
// Badge-ändringar + säkerhetsventil om titeln ändras på annat sätt
new MutationObserver(() => {
  if (BADGE_SELECTOR) check();
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
setInterval(check, 5000);
check();
