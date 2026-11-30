import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { admin } from '@/lib/secrets';
import { getUsers } from '@/lib/users';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

const jsonReply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: privateHeaders });

async function isActiveSessionUser(username: string): Promise<boolean> {
  try {
    const users = await getUsers();
    return users.some((u) => u.username === username);
  } catch {
    return username !== 'kvist';
  }
}

function isMissingRelation(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return code === '42P01' || /does not exist/i.test(msg);
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveSessionUser(session.username))) {
    return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);
  }

  try {
    const sb = admin();
    const { data: threadRows, error: threadErr } = await sb
      .from('ai_coach_threads')
      .select('id,title,subject_scope,created_at,updated_at')
      .eq('owner_username', session.username)
      .order('updated_at', { ascending: false })
      .limit(24);

    if (threadErr) {
      if (isMissingRelation(threadErr)) {
        return jsonReply({ ok: true, storage: 'local', threads: [] });
      }
      return jsonReply({ error: 'Kunde inte hämta sparade AI Coach-trådar.' }, 500);
    }

    const { data: msgRows, error: msgErr } = await sb
      .from('ai_coach_messages')
      .select('id,thread_id,role,content,model,created_at')
      .eq('owner_username', session.username)
      .order('created_at', { ascending: true })
      .limit(500);

    if (msgErr && !isMissingRelation(msgErr)) {
      return jsonReply({ error: 'Kunde inte hämta meddelanden för AI Coach.' }, 500);
    }

    const byThread = new Map<string, any[]>();
    for (const m of msgRows || []) {
      const list = byThread.get(String(m.thread_id)) || [];
      list.push({
        id: String(m.id),
        role: m.role === 'assistant' || m.role === 'error' ? m.role : 'user',
        content: String(m.content || ''),
        model: m.model ? String(m.model) : undefined,
        createdAt: String(m.created_at || ''),
      });
      byThread.set(String(m.thread_id), list);
    }

    const threads = (threadRows || []).map((t: any) => ({
      id: String(t.id),
      title: String(t.title || 'Ny AI Coach-chatt'),
      subject: String(t.subject_scope || 'self'),
      updatedAt: String(t.updated_at || t.created_at || ''),
      messages: byThread.get(String(t.id)) || [],
    }));

    return jsonReply({ ok: true, storage: 'supabase', threads });
  } catch {
    return jsonReply({ ok: true, storage: 'local', threads: [] });
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveSessionUser(session.username))) {
    return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonReply({ error: 'Ogiltig JSON.' }, 400);
  }

  const threadId = String(body?.threadId || '').trim().slice(0, 80);
  const title = String(body?.title || 'Ny AI Coach-chatt').trim().slice(0, 140) || 'Ny AI Coach-chatt';
  const subjectScope = String(body?.subject || (session.role === 'manager' ? 'team' : session.username)).trim().slice(0, 40);
  const messages = Array.isArray(body?.messages) ? body.messages : [];

  if (!threadId || !/^[a-zA-Z0-9_-]{3,80}$/.test(threadId)) {
    return jsonReply({ error: 'Ogiltigt tråd-ID.' }, 400);
  }

  const cleanMsgs = messages
    .filter(
      (m: any) =>
        (m?.role === 'user' || m?.role === 'assistant' || m?.role === 'error') &&
        typeof m?.content === 'string' &&
        m.content.trim().length > 0,
    )
    .slice(-40)
    .map((m: any) => ({
      thread_id: threadId,
      owner_username: session.username,
      role: m.role,
      content: m.content.trim().slice(0, 24000),
      model: m?.model ? String(m.model).slice(0, 80) : null,
    }));

  try {
    const sb = admin();
    // Verify ownership if thread already exists
    const { data: existing, error: existErr } = await sb
      .from('ai_coach_threads')
      .select('id,owner_username')
      .eq('id', threadId)
      .limit(1);

    if (existErr) {
      if (isMissingRelation(existErr)) return jsonReply({ ok: true, storage: 'local' });
      return jsonReply({ error: 'Kunde inte spara tråden.' }, 500);
    }

    if (existing && existing.length > 0 && existing[0].owner_username !== session.username) {
      return jsonReply({ error: 'Åtkomst nekad.' }, 403);
    }

    const { error: upsertErr } = await sb.from('ai_coach_threads').upsert(
      {
        id: threadId,
        owner_username: session.username,
        title,
        subject_scope: subjectScope,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

    if (upsertErr) {
      if (isMissingRelation(upsertErr)) return jsonReply({ ok: true, storage: 'local' });
      return jsonReply({ error: 'Kunde inte spara konversationen.' }, 500);
    }

    if (cleanMsgs.length > 0) {
      await sb
        .from('ai_coach_messages')
        .delete()
        .eq('thread_id', threadId)
        .eq('owner_username', session.username);
      await sb.from('ai_coach_messages').insert(cleanMsgs);
    }

    return jsonReply({ ok: true, storage: 'supabase' });
  } catch {
    return jsonReply({ ok: true, storage: 'local' });
  }
}

export async function DELETE(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveSessionUser(session.username))) {
    return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);
  }

  const url = new URL(req.url);
  const threadId = (url.searchParams.get('id') || '').trim();
  if (!threadId || !/^[a-zA-Z0-9_-]{3,80}$/.test(threadId)) {
    return jsonReply({ error: 'Ogiltigt tråd-ID.' }, 400);
  }

  try {
    const sb = admin();
    const { error } = await sb
      .from('ai_coach_threads')
      .delete()
      .eq('id', threadId)
      .eq('owner_username', session.username);

    if (error && !isMissingRelation(error)) {
      return jsonReply({ error: 'Kunde inte radera tråden.' }, 500);
    }
    return jsonReply({ ok: true });
  } catch {
    return jsonReply({ ok: true });
  }
}
