/* StilleAffe Companion — background (service worker).
 * Vidarebefordrar oläst-räknaren från HeroBase-fliken till StilleAffe-fliken.
 * Håller bara en lista över registrerade StilleAffe-flikar — inget lagras,
 * inget skickas någon annanstans.
 */

const stilleaffeTabs = new Set();

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'stilleaffe-register' && sender.tab && sender.tab.id != null) {
    stilleaffeTabs.add(sender.tab.id);
    return;
  }

  if (msg.type === 'herobase-unread') {
    const count = typeof msg.count === 'number' && msg.count >= 0 ? Math.floor(msg.count) : 0;
    for (const tabId of stilleaffeTabs) {
      chrome.tabs.sendMessage(tabId, { type: 'stilleaffe-unread', count }).catch(() => {
        stilleaffeTabs.delete(tabId); // fliken stängd — rensa
      });
    }
  }
});

chrome.tabs.onRemoved.addListener((tabId) => stilleaffeTabs.delete(tabId));
