// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppProvider } from '@/components/app-provider';
import { parseSpotifyEmbedUrl } from '@/lib/spotify-embed';
import { todayISO } from '@/lib/calc';

const ME = { username: 'stille', display_name: 'Stille', role: 'seller' as const };
const GOALS = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Spotify Official Embed parser', () => {
  it('parses standard open.spotify.com URLs, locale prefixes and spotify: URIs cleanly', () => {
    expect(parseSpotifyEmbedUrl('https://open.spotify.com/playlist/37i9dQZF1DX8tZsk68tuDw?si=abc123')).toEqual({
      type: 'playlist',
      id: '37i9dQZF1DX8tZsk68tuDw',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX8tZsk68tuDw?theme=0',
      shareUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX8tZsk68tuDw',
    });

    expect(parseSpotifyEmbedUrl('https://open.spotify.com/intl-sv/track/0nrRP2bk19rLc0orkWPQk2')).toEqual({
      type: 'track',
      id: '0nrRP2bk19rLc0orkWPQk2',
      embedUrl: 'https://open.spotify.com/embed/track/0nrRP2bk19rLc0orkWPQk2?theme=0',
      shareUrl: 'https://open.spotify.com/track/0nrRP2bk19rLc0orkWPQk2',
    });

    expect(parseSpotifyEmbedUrl('spotify:album:2cWBKxf2zP475285L9n78a')).toEqual({
      type: 'album',
      id: '2cWBKxf2zP475285L9n78a',
      embedUrl: 'https://open.spotify.com/embed/album/2cWBKxf2zP475285L9n78a?theme=0',
      shareUrl: 'https://open.spotify.com/album/2cWBKxf2zP475285L9n78a',
    });
  });

  it('rejects non-Spotify URLs and unsafe protocols', () => {
    expect(parseSpotifyEmbedUrl('https://evil.example/playlist/37i9dQZF1DX8tZsk68tuDw')).toBeNull();
    expect(parseSpotifyEmbedUrl('javascript:alert(1)')).toBeNull();
    expect(parseSpotifyEmbedUrl('https://open.spotify.com/playlist/bad')).toBeNull();
  });
});

describe('Clean Rebuild UI & Workflow Invariants', () => {
  it('AI Coach sends one-click starter prompt immediately and streams reply cleanly', async () => {
    const today = todayISO();
    const { default: AiCoachPage } = await import('@/app/(app)/ai-coach/page');
    let postBody: any = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/api/ai-coach' && (!init || !init.method || init.method === 'GET')) {
          return new Response(
            JSON.stringify({
              connected: true,
              provider: 'Anthropic Claude',
              model: 'claude-sonnet-4-5-20250929',
              source: 'env',
              reason: 'Redo',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url.startsWith('/api/ai-coach/threads')) {
          return new Response(JSON.stringify({ ok: true, threads: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/api/ai-coach' && init?.method === 'POST') {
          postBody = JSON.parse(String(init.body || '{}'));
          const enc = new TextEncoder();
          const stream = new ReadableStream({
            start(c) {
              c.enqueue(enc.encode('data: {"type":"delta","text":"Svar baserat på din riktiga data."}\n\n'));
              c.enqueue(enc.encode('data: {"type":"done","model":"claude-sonnet-4-5-20250929"}\n\n'));
              c.close();
            },
          });
          return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }
        return new Response(
          JSON.stringify({
            me: ME,
            team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [] }],
            myEntries: [],
            monthlyGoals: [],
            activity: [],
            now: today,
          }),
        );
      }),
    );

    const view = render(<AppProvider user={ME}><AiCoachPage /></AppProvider>);
    await waitFor(() => expect(view.container.textContent).toContain('Ansluten'));

    const starters = view.container.querySelectorAll('.ai-starter-btn');
    expect(starters.length).toBe(4);
    await act(async () => {
      fireEvent.click(starters[0]);
    });

    await waitFor(() => expect(view.container.textContent).toContain('Svar baserat på din riktiga data.'));
    expect(postBody?.messages?.[0]?.role).toBe('user');
  });

  it('TeamChat supports Slack-like inline edit on own message & loads older messages via pagination', async () => {
    const today = todayISO();
    const { default: TeamChatPage } = await import('@/app/(app)/team/chat/page');
    const calls: { url: string; body?: any }[] = [];
    window.HTMLElement.prototype.scrollIntoView = vi.fn();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
        if (url.includes('before_id=10')) {
          return new Response(
            JSON.stringify({
              messages: [
                {
                  id: 5,
                  sender_username: 'affe',
                  sender_name: 'Andreen',
                  sender_role: 'manager',
                  body: 'Äldre meddelande från igår',
                  reply_to_id: null,
                  reactions: {},
                  created_at: '2026-11-17T10:00:00Z',
                },
              ],
              presence: [],
              unreadCount: 0,
              lastReadId: 10,
              muted: false,
              hasMore: false,
            }),
          );
        }
        if (url.startsWith('/api/chat')) {
          return new Response(
            JSON.stringify({
              messages: [
                {
                  id: 10,
                  sender_username: 'stille',
                  sender_name: 'Stille',
                  sender_role: 'seller',
                  body: 'Ursprungligt meddelande',
                  reply_to_id: null,
                  reactions: {},
                  created_at: '2026-11-18T09:00:00Z',
                },
              ],
              presence: [
                {
                  username: 'stille',
                  display_name: 'Stille',
                  role: 'seller',
                  online: true,
                  typing: false,
                  last_seen_at: '2026-11-18T09:01:00Z',
                  last_read_id: 10,
                },
              ],
              unreadCount: 0,
              lastReadId: 10,
              muted: false,
              hasMore: true,
            }),
          );
        }
        return new Response(
          JSON.stringify({ me: ME, team: [], myEntries: [], monthlyGoals: [], activity: [], now: today }),
        );
      }),
    );

    const view = render(<AppProvider user={ME}><TeamChatPage /></AppProvider>);
    await waitFor(() => expect(view.container.textContent).toContain('Ursprungligt meddelande'));

    // Load older messages button appears when hasMore is true
    const olderBtn = screen.getByRole('button', { name: 'Visa äldre meddelanden' });
    await act(async () => {
      fireEvent.click(olderBtn);
    });
    await waitFor(() => expect(view.container.textContent).toContain('Äldre meddelande från igår'));

    // Edit own message inline
    const editBtn = screen.getByTitle('Redigera');
    fireEvent.click(editBtn);
    const editArea = view.container.querySelector('textarea.chat-edit-input') as HTMLTextAreaElement;
    expect(editArea).toBeTruthy();
    fireEvent.change(editArea, { target: { value: 'Uppdaterat meddelande' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    });
    expect(calls.some((c) => c.body?.action === 'edit' && c.body?.body === 'Uppdaterat meddelande')).toBe(true);
  });

  it('Motivation loads official Label Lab Radio Spotify playlist and opens Spotify account connect modal', async () => {
    const today = todayISO();
    const { default: MotivationPage } = await import('@/app/(app)/motivation/page');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ me: ME, team: [], myEntries: [], monthlyGoals: [], activity: [], now: today })),
      ),
    );

    const view = render(<AppProvider user={ME}><MotivationPage /></AppProvider>);
    await waitFor(() => expect(view.container.textContent).toContain('Officiell Label Lab Radio · Spotify'));
    expect(view.container.textContent).not.toContain('CHICAGO NIGHTS');
    expect(view.container.textContent).not.toContain('RapCaviar');
    expect(view.container.textContent).not.toContain('Housewerk');

    const iframe = view.container.querySelector('iframe[title="Spotify Musikspelare"]') as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    expect(iframe.src).toBe('https://open.spotify.com/embed/playlist/3SvjoGoo8opOcxKzgijuyE?theme=0');

    fireEvent.click(screen.getByRole('button', { name: /Koppla Spotify-konto/i }));
    await waitFor(() => expect(document.body.textContent).toContain('Logga in på Spotify'));
  });

  it('GoalsPage isolates non-current month edits so current month baseline is never overwritten', async () => {
    const today = '2026-11-20';
    const { default: GoalsPage } = await import('@/app/(app)/goals/page');
    const calls: { url: string; body: any }[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === 'POST') {
          calls.push({ url, body: JSON.parse(String(init.body || '{}')) });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            me: ME,
            team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [] }],
            myEntries: [],
            monthlyGoals: [{ month_key: '2026-11', scope: 'personal', username: 'stille', sales_target: 140, tb_target: 60000 }],
            activity: [],
            dailyFocusToday: null,
            now: today,
          }),
        );
      }),
    );

    const view = render(<AppProvider user={ME}><GoalsPage /></AppProvider>);
    await waitFor(() => expect(view.container.querySelector('select[aria-label="Välj månad för mål"]')).toBeTruthy());

    // Switch to December 2026
    const monthSelect = view.container.querySelector('select[aria-label="Välj månad för mål"]') as HTMLSelectElement;
    fireEvent.change(monthSelect, { target: { value: '2026-12' } });

    const monthSalesInput = view.container.querySelector('#goal-month-sales') as HTMLInputElement;
    fireEvent.change(monthSalesInput, { target: { value: '185' } });

    await act(async () => {
      fireEvent.click(view.getByText('Spara Mina mål'));
    });

    const monthlyPost = calls.find((c) => c.url === '/api/monthly-goals')?.body;
    const baselinePost = calls.find((c) => c.url === '/api/goals')?.body;
    expect(monthlyPost?.month_key).toBe('2026-12');
    expect(monthlyPost?.sales_target).toBe(185);
    expect(baselinePost?.monthly_sales).toBe(140);
  });
});
