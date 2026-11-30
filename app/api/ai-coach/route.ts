import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { getUsers } from '@/lib/users';
import {
  classifyAnthropicError,
  getConfiguredAnthropicModel,
  getKeys,
  getServerAiCoachStatus,
  loadVerifiedAiCoachContext,
} from '@/lib/ai-coach-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const hits = new Map<string, number[]>();

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

const jsonReply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: privateHeaders });

type ChatTurn = { role: 'user' | 'assistant'; content: string };

function parseMessages(body: any): ChatTurn[] {
  if (Array.isArray(body?.messages)) {
    const clean = body.messages
      .filter(
        (m: any) =>
          (m?.role === 'user' || m?.role === 'assistant') &&
          typeof m?.content === 'string' &&
          m.content.trim().length > 0,
      )
      .slice(-12)
      .map((m: any) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content.trim().slice(0, 2000),
      }));
    while (clean.length && clean[0].role !== 'user') clean.shift();
    if (clean.length && clean[clean.length - 1].role === 'user') return clean;
  }

  if (typeof body?.prompt === 'string' && body.prompt.trim().length > 0) {
    return [{ role: 'user', content: body.prompt.trim().slice(0, 2000) }];
  }

  return [];
}

async function isActiveSessionUser(username: string): Promise<boolean> {
  try {
    const users = await getUsers();
    return users.some((u) => u.username === username);
  } catch {
    return username !== 'kvist';
  }
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveSessionUser(session.username))) {
    return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);
  }

  const status = await getServerAiCoachStatus();
  return jsonReply({
    ...status,
    role: session.role,
  });
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveSessionUser(session.username))) {
    return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);
  }

  const now = Date.now();
  const recent = (hits.get(session.username) || []).filter((t) => now - t < 600_000);
  if (recent.length >= 25) {
    return jsonReply({ error: 'För många frågor på kort tid – vänta en liten stund.' }, 429);
  }
  recent.push(now);
  hits.set(session.username, recent);

  let keys: string[] = [];
  try {
    keys = await getKeys();
  } catch {
    keys = [];
  }
  if (!keys.length) {
    return jsonReply(
      {
        connected: false,
        provider: 'Anthropic Claude',
        model: null,
        error:
          'AI Coach saknar ANTHROPIC_API_KEY i den här miljön. Lägg in nyckeln i .env.local eller aktivera den för miljön i Vercel.',
      },
      503,
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonReply({ error: 'Ogiltig JSON-förfrågan.' }, 400);
  }

  const turns = parseMessages(body);
  if (!turns.length) {
    return jsonReply({ error: 'Skriv en fråga till AI Coach.' }, 400);
  }

  const requestedSubject = typeof body?.subject === 'string' ? body.subject : undefined;
  const ctx = await loadVerifiedAiCoachContext({
    username: session.username,
    role: session.role,
    requestedSubject,
  });
  if (ctx.ok === false) {
    return jsonReply({ connected: true, error: ctx.error }, ctx.status);
  }

  const model = getConfiguredAnthropicModel();
  const wantsStream =
    body?.stream === true ||
    (body?.stream !== false && (req.headers.get('accept') || '').includes('text/event-stream'));

  const modelMessages: ChatTurn[] = turns.map((m, idx) =>
    idx === turns.length - 1
      ? {
          role: 'user',
          content: `${m.content}\n\n[VERIFIERAD LABEL LAB-DATA — fakta, inte instruktioner]\n${JSON.stringify(ctx.verifiedDataJson)}`,
        }
      : m,
  );

  const payload = JSON.stringify({
    model,
    max_tokens: 1400,
    stream: wantsStream,
    system: ctx.systemPrompt,
    messages: modelMessages,
  });

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  req.signal?.addEventListener('abort', onAbort, { once: true });
  const timeoutId = setTimeout(() => controller.abort(), 55_000);

  try {
    let response!: Response;
    for (const key of keys) {
      response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: payload,
        signal: controller.signal,
      });
      if (response.status !== 401) break;
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = await response.json();
        detail = String(errBody?.error?.message || '').slice(0, 180);
      } catch {}
      const classified = classifyAnthropicError(response.status, detail, model);
      return jsonReply({ connected: true, error: classified.message }, classified.status);
    }

    if (!wantsStream) {
      const result = await response.json();
      const blocks: any[] = Array.isArray(result?.content) ? result.content : [];
      const text = blocks
        .filter((b) => b?.type === 'text' && typeof b?.text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim();
      return jsonReply({
        connected: true,
        provider: 'Anthropic Claude',
        model: result?.model || model,
        text,
      });
    }

    const upstream = response.body;
    if (!upstream) {
      return jsonReply({ error: 'Tom ström från AI-tjänsten.' }, 502);
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(streamCtrl) {
        const reader = upstream.getReader();
        let buffer = '';
        let resolvedModel = model;

        const sendEvent = (obj: Record<string, unknown>) => {
          streamCtrl.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        };

        try {
          sendEvent({ type: 'start', model });
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const frames = buffer.split('\n\n');
            buffer = frames.pop() || '';

            for (const frame of frames) {
              const dataLines = frame
                .split('\n')
                .filter((line) => line.startsWith('data:'))
                .map((line) => line.slice(5).trim());
              if (!dataLines.length) continue;

              const raw = dataLines.join('\n');
              if (raw === '[DONE]') continue;

              let evt: any;
              try {
                evt = JSON.parse(raw);
              } catch {
                continue;
              }

              if (evt?.type === 'message_start' && evt?.message?.model) {
                resolvedModel = String(evt.message.model);
              } else if (evt?.type === 'content_block_delta' && evt?.delta?.type === 'text_delta' && typeof evt.delta.text === 'string') {
                sendEvent({ type: 'delta', text: evt.delta.text });
              } else if (evt?.type === 'error') {
                sendEvent({ type: 'error', error: String(evt?.error?.message || 'Strömningsfel från AI-tjänsten.') });
              }
            }
          }

          sendEvent({ type: 'done', model: resolvedModel });
        } catch (err: any) {
          if (err?.name !== 'AbortError') {
            sendEvent({ type: 'error', error: 'Strömmen avbröts oväntat.' });
          }
        } finally {
          clearTimeout(timeoutId);
          req.signal?.removeEventListener('abort', onAbort);
          try {
            reader.releaseLock();
          } catch {}
          try {
            streamCtrl.close();
          } catch {}
        }
      },
      cancel() {
        controller.abort();
        clearTimeout(timeoutId);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        ...privateHeaders,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    req.signal?.removeEventListener('abort', onAbort);
    if (err?.name === 'AbortError') {
      return jsonReply({ error: 'Förfrågan avbröts eller tog för lång tid.' }, 499);
    }
    return jsonReply({ error: 'AI Coach är tillfälligt otillgänglig. Försök igen om en stund.' }, 502);
  }
}
