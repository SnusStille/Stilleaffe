/* StilleAffe Companion — brygga på StilleAffe-sidan.
 * Registrerar fliken hos background, markerar för appen att tillägget är
 * installerat och översätter tilläggsmeddelanden till vanliga window-
 * meddelanden som StilleAffe lyssnar på (se lib/companion.ts).
 */

(function () {
  document.documentElement.dataset.llCompanion = '1';

  window.postMessage({ source: 'stilleaffe-companion', type: 'ping' }, window.location.origin);

  try {
    chrome.runtime.sendMessage({ type: 'stilleaffe-register' });
  } catch {
    /* ignoreras — appen fungerar utan tillägget */
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'stilleaffe-unread') return;
    const count = typeof msg.count === 'number' && msg.count >= 0 ? Math.floor(msg.count) : 0;
    window.postMessage({ source: 'stilleaffe-companion', type: 'unread', count }, window.location.origin);
  });
})();
