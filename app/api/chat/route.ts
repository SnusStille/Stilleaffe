import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import {
  MEMBER_STATUS_IDS,
  normalizeChatChannel,
  normalizeMemberStatus,
} from '@/lib/chat-constants';
import { generateChatBotReply } from '@/lib/chat-ai';
import {
  deleteChatMessage,
  editChatMessage,
  listTeamChatSnapshot,
  sendChatMessage,
  toggleChatReaction,
  togglePinChatMessage,
  updateChatReadCursor,
} from '@/lib/chat-store';
import { getUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
const noStore = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

async function requireActiveTeamSession(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return { error: fail('Inte inloggad', 401) };
  if (session.username === 'kvist') return { error: fail('Åtkomst nekad.', 403) };
  try {
    const user = await getUser(session.username);
    if (!user) return { error: fail('Endast aktiva teammedlemmar har åtkomst till Team Chat.', 403) };
    return { session, user };
  } catch (e: any) {
    return { error: fail('Databasen är inte konfigurerad: ' + (e?.message || 'okänt fel'), 503) };
  }
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return fail('Inte inloggad', 401);
  if (session.username === 'kvist') return fail('Åtkomst nekad.', 403);

  try {
    const auth = await requireActiveTeamSession(req);
    if ('error' in auth && auth.error) return auth.error;
    const url = new URL(req.url);
    const limitParam = Number(url.searchParams.get('limit') || 100);
    const beforeParam = url.searchParams.get('before_id');
    const limit = Number.isFinite(limitParam) ? Math.min(160, Math.max(10, Math.round(limitParam))) : 100;
    const beforeId = beforeParam && Number.isSafeInteger(Number(beforeParam)) && Number(beforeParam) > 0
      ? Number(beforeParam)
      : null;
    const snapshot = await listTeamChatSnapshot(session.username, limit, beforeId);
    return NextResponse.json(snapshot, { headers: noStore });
  } catch (e: any) {
    const msg = e?.message || 'okänt fel';
    return fail('Kunde inte hämta Team Chat: ' + msg, /NEXT_PUBLIC_SUPABASE_URL|SUPABASE/i.test(msg) ? 503 : 500);
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return fail('Inte inloggad', 401);
  if (session.username === 'kvist') return fail('Åtkomst nekad.', 403);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail('Ogiltig förfrågan');
  }

  const action = String(body?.action || 'send');
  if (action === 'send') {
    const text = String(body?.body || '').trim();
    if (!text) return fail('Meddelandet kan inte vara tomt.');
    if (text.length > 2000) return fail('Meddelandet får vara högst 2000 tecken.');
    if (body?.reply_to_id != null && (!Number.isSafeInteger(Number(body.reply_to_id)) || Number(body.reply_to_id) < 1)) {
      return fail('Ogiltigt svars-id.');
    }
  } else if (action === 'edit') {
    if (!Number.isSafeInteger(Number(body?.message_id)) || Number(body.message_id) < 1) return fail('Ogiltigt meddelande-id.');
    const text = String(body?.body || '').trim();
    if (!text) return fail('Meddelandet kan inte vara tomt.');
    if (text.length > 2000) return fail('Meddelandet får vara högst 2000 tecken.');
  } else if (action === 'react') {
    if (!Number.isSafeInteger(Number(body?.message_id)) || Number(body.message_id) < 1) return fail('Ogiltigt meddelande-id.');
    if (!body?.emoji || typeof body.emoji !== 'string') return fail('Ogiltig reaktion.');
  } else if (action === 'delete' || action === 'pin') {
    if (!Number.isSafeInteger(Number(body?.message_id)) || Number(body.message_id) < 1) return fail('Ogiltigt meddelande-id.');
  } else if (action === 'status') {
    if (body?.status != null && !MEMBER_STATUS_IDS.has(String(body.status) as any)) {
      return fail('Ogiltig status.');
    }
  } else if (action === 'ask_bot') {
    // optional prompt string
  } else if (action !== 'read' && action !== 'typing' && action !== 'mute') {
    return fail('Okänd chattåtgärd.');
  }

  const auth = await requireActiveTeamSession(req);
  if ('error' in auth && auth.error) return auth.error;

  try {
    if (action === 'send') {
      const channel = normalizeChatChannel(body?.channel);
      const text = String(body.body);
      const message = await sendChatMessage({
        sender_username: session.username,
        channel,
        body: text,
        reply_to_id: body?.reply_to_id ? Number(body.reply_to_id) : null,
      });

      // If user explicitly addresses @AI or /ai, post an immediate bot response in the same channel
      if (/^(?:@ai|\/ai)\b/i.test(text.trim())) {
        try {
          const promptText = text.trim().replace(/^(?:@ai|\/ai)\s*/i, '');
          const replyText = await generateChatBotReply({
            requesterUsername: session.username,
            channel,
            prompt: promptText,
          });
          await sendChatMessage({
            sender_username: session.username,
            channel,
            bot_name: 'Label Lab AI',
            reply_to_id: message.id,
            body: replyText,
          });
        } catch {}
      }

      return NextResponse.json({ ok: true, message }, { headers: noStore });
    }
    if (action === 'ask_bot') {
      const channel = normalizeChatChannel(body?.channel);
      const promptText = String(body?.prompt || '').trim().slice(0, 500);
      const replyText = await generateChatBotReply({
        requesterUsername: session.username,
        channel,
        prompt: promptText,
      });
      const message = await sendChatMessage({
        sender_username: session.username,
        channel,
        bot_name: 'Label Lab AI',
        body: replyText,
      });
      return NextResponse.json({ ok: true, message }, { headers: noStore });
    }
    if (action === 'status') {
      await updateChatReadCursor({
        username: session.username,
        status: normalizeMemberStatus(body?.status),
        status_text: body?.status_text !== undefined ? String(body.status_text) : undefined,
      });
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    if (action === 'edit') {
      const updated = await editChatMessage({
        message_id: Number(body.message_id),
        body: String(body.body),
        username: session.username,
      });
      return NextResponse.json({ ok: true, updated }, { headers: noStore });
    }
    if (action === 'react') {
      const reactions = await toggleChatReaction({
        message_id: Number(body.message_id),
        emoji: String(body.emoji),
        username: session.username,
      });
      return NextResponse.json({ ok: true, reactions }, { headers: noStore });
    }
    if (action === 'delete') {
      await deleteChatMessage({
        message_id: Number(body.message_id),
        username: session.username,
      });
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    if (action === 'pin') {
      const pinnedIds = await togglePinChatMessage({
        message_id: Number(body.message_id),
      });
      return NextResponse.json({ ok: true, pinnedIds }, { headers: noStore });
    }
    if (action === 'read') {
      await updateChatReadCursor({
        username: session.username,
        last_read_id: Number(body?.last_read_id || 0),
        typing: false,
      });
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    if (action === 'typing') {
      await updateChatReadCursor({
        username: session.username,
        typing: Boolean(body?.typing),
      });
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    if (action === 'mute') {
      await updateChatReadCursor({
        username: session.username,
        muted: Boolean(body?.muted),
      });
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    return fail('Okänd chattåtgärd.');
  } catch (e: any) {
    const msg = e?.message || 'okänt fel';
    const status = /bara (ta bort|redigera) dina egna/i.test(msg)
      ? 403
      : /hittades inte/i.test(msg)
        ? 404
        : /NEXT_PUBLIC_SUPABASE_URL|SUPABASE/i.test(msg)
          ? 503
          : 400;
    return fail(msg, status);
  }
}
