/* ------------------------------------------------------------------ *
 * Power Phrases — gemensamt anrop till Anthropic för Remix och träning.
 * Använder samma nycklar och modellkandidater som AI-coachen.
 * ------------------------------------------------------------------ */

import { classifyAnthropicError, getAnthropicModelCandidates } from '@/lib/ai-coach-server';

export type ClaudeMessage = { role: 'user' | 'assistant'; content: string };

export type ClaudeResult =
  | { ok: true; text: string; model: string }
  | { ok: false; status: number; error: string };

const TIMEOUT_MS = 25_000;

/**
 * Skickar ett anrop till första fungerande modell. Byter modell bara vid
 * "modellen finns inte"-fel. Andra fel avbryter direkt.
 */
export async function requestClaude(opts: {
  keys: string[];
  system: string;
  messages: ClaudeMessage[];
  maxTokens: number;
  temperature: number;
}): Promise<ClaudeResult> {
  if (!opts.keys.length) return { ok: false, status: 503, error: 'AI är inte aktiverad i den här miljön.' };
  const models = getAnthropicModelCandidates();
  let lastError = 'Kunde inte skapa svar just nu.';
  let lastStatus = 502;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': opts.keys[0], 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model,
          max_tokens: opts.maxTokens,
          temperature: opts.temperature,
          system: opts.system,
          messages: opts.messages,
        }),
        signal: controller.signal,
      });
      if (res.ok) {
        const json: any = await res.json().catch(() => ({}));
        const text = Array.isArray(json?.content) ? json.content.map((c: any) => c?.text || '').join('') : '';
        if (!text.trim()) return { ok: false, status: 502, error: 'AI-tjänsten svarade tomt. Försök igen.' };
        return { ok: true, text, model };
      }
      const err: any = await res.json().catch(() => ({}));
      const msg = String(err?.error?.message || `HTTP ${res.status}`);
      lastError = classifyAnthropicError(res.status, msg, model).message;
      lastStatus = 502;
      if (res.status !== 404 && !(res.status === 400 && /model/i.test(msg))) break;
    } catch (e: any) {
      lastError = e?.name === 'AbortError' ? 'AI-tjänsten svarade inte i tid.' : 'Kunde inte nå AI-tjänsten.';
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: lastStatus, error: lastError };
}
