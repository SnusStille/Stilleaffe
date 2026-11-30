import { sessionFromRequest } from '@/lib/auth';
import { listTeamChatSnapshot, subscribeChatEvents } from '@/lib/chat-store';
import { getUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Inte inloggad' }), {
      status: 401,
      headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
    });
  }
  if (session.username === 'kvist') {
    return new Response(JSON.stringify({ error: 'Åtkomst nekad.' }), {
      status: 403,
      headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
    });
  }

  try {
    const user = await getUser(session.username);
    if (!user) {
      return new Response(JSON.stringify({ error: 'Behörighet saknas.' }), { status: 403 });
    }
  } catch {
    return new Response(JSON.stringify({ error: 'Databas ej konfigurerad.' }), { status: 503 });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastSignature = '';

      const pushSnapshot = async () => {
        if (closed) return;
        try {
          const snap = await listTeamChatSnapshot(session.username, 100);
          const sig = [
            snap.messages.length,
            snap.messages[snap.messages.length - 1]?.id || 0,
            snap.messages.filter((m) => Boolean(m.deleted_at)).length,
            snap.messages.map((m) => m.edited_at || '').join(','),
            snap.unreadCount,
            snap.lastReadId,
            snap.muted ? 1 : 0,
            snap.presence.map((p) => `${p.last_read_id}:${p.online ? 1 : 0}${p.typing ? 1 : 0}`).join(','),
            snap.messages.map((m) => Object.entries(m.reactions || {}).map(([k, v]) => k + v.length).join(',')).join('|'),
            (snap.pinnedIds || []).join(','),
          ].join('::');
          if (sig !== lastSignature) {
            lastSignature = sig;
            controller.enqueue(encoder.encode(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`));
          }
        } catch {}
      };

      await pushSnapshot();
      const unsub = subscribeChatEvents(() => {
        void pushSnapshot();
      });
      // Fast light sync across serverless workers + heartbeat keepalive
      const syncTimer = setInterval(() => {
        void pushSnapshot();
      }, 2500);
      const pingTimer = setInterval(() => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
          } catch {}
        }
      }, 15000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        unsub();
        clearInterval(syncTimer);
        clearInterval(pingTimer);
        try {
          controller.close();
        } catch {}
      };

      req.signal?.addEventListener('abort', cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'private, no-cache, no-transform',
      connection: 'keep-alive',
    },
  });
}
