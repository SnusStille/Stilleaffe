// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { Shell } from '@/components/shell';
import TeamChatPage from '@/app/(app)/team/chat/page';
import {
  CHAT_CHANNELS,
  MEMBER_STATUSES,
  getMemberStatusDef,
  normalizeChatChannel,
  normalizeMemberStatus,
} from '@/lib/chat-constants';

let mockPathname = '/team/chat';
const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: mockPush, replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const SELLER_ME = { username: 'stille', display_name: 'Stille', role: 'seller' as const };
const GOALS = {
  daily_sales: 7,
  daily_tb: 3500,
  weekly_sales: 35,
  weekly_tb: 17500,
  monthly_sales: 140,
  monthly_tb: 70000,
  planned_hours: 140,
  updated_at: '',
};

beforeEach(() => {
  mockPathname = '/team/chat';
  mockPush.mockReset();
  if (typeof Element !== 'undefined') {
    Element.prototype.scrollIntoView = vi.fn();
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('V3 Overhaul — Chat channels, AI Sales Bot, Status, Daily Goal Badge & Sidebar Fit', () => {
  it('defines expected Verktyg-style chat channels and member availability statuses', () => {
    expect(CHAT_CHANNELS.map((c) => c.id)).toEqual(['allmant', 'salj', 'mal', 'taktik', 'pepp']);
    expect(normalizeChatChannel('salj')).toBe('salj');
    expect(normalizeChatChannel('unknown')).toBe('allmant');

    expect(MEMBER_STATUSES.map((s) => s.id)).toEqual(['available', 'calling', 'focus', 'dnd', 'away']);
    expect(normalizeMemberStatus('dnd')).toBe('dnd');
    expect(getMemberStatusDef('dnd').label).toBe('Stör ej');
  });

  it('TeamChatPage renders channel tabs, AI bot sale posts in #sälj, DND status selector, and profile daily goals', async () => {
    const today = '2026-11-29';
    const entries = [
      {
        id: 1,
        seller_username: 'stille',
        entry_date: today,
        sales: 5,
        tb_sek: 2250,
        hours: 5,
        calls: 42,
        rating: 4,
        mood: 'great',
        tags: [],
        note: '',
      },
    ];
    let currentStatus = 'available';
    const postedBodies: any[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith('/api/chat')) {
          if (init?.method === 'POST') {
            const parsed = JSON.parse(String(init.body || '{}'));
            postedBodies.push(parsed);
            if (parsed.action === 'status') currentStatus = parsed.status;
            return new Response(JSON.stringify({ ok: true }));
          }
          return new Response(
            JSON.stringify({
              messages: [
                {
                  id: 10,
                  sender_username: 'stille',
                  sender_name: 'Stille',
                  sender_role: 'seller',
                  channel: 'allmant',
                  body: 'God morgon teamet!',
                  reply_to_id: null,
                  reactions: {},
                  created_at: `${today}T08:00:00Z`,
                },
                {
                  id: 11,
                  sender_username: 'stille',
                  sender_name: 'Sälj-AI',
                  sender_role: 'seller',
                  channel: 'salj',
                  bot_name: 'Sälj-AI',
                  body: '📊 Stille loggade +2 sälj idag (5/7 sälj · 2 250 kr TB). 2 kvar till dagsmålet!',
                  reply_to_id: null,
                  reactions: {},
                  created_at: `${today}T10:15:00Z`,
                },
              ],
              presence: [
                {
                  username: 'stille',
                  display_name: 'Stille',
                  role: 'seller',
                  online: true,
                  typing: false,
                  status: currentStatus,
                  status_text: '',
                  last_seen_at: `${today}T10:20:00Z`,
                  last_read_id: 11,
                },
                {
                  username: 'affe',
                  display_name: 'Andreen',
                  role: 'manager',
                  online: true,
                  typing: false,
                  status: 'dnd',
                  status_text: 'Kundmöte',
                  last_seen_at: `${today}T10:20:00Z`,
                  last_read_id: 11,
                },
              ],
              unreadCount: 0,
              lastReadId: 11,
              muted: false,
            }),
          );
        }
        return new Response(
          JSON.stringify({
            me: SELLER_ME,
            team: [
              { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries },
              { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
            ],
            myEntries: entries,
            monthlyGoals: [],
            activity: [],
            now: `${today}T10:20:00Z`,
          }),
        );
      }),
    );

    const view = render(
      <AppProvider user={SELLER_ME}>
        <TeamChatPage />
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.textContent).toContain('God morgon teamet!'));

    // Profile daily goal badge ("5/7") and Stör ej status visible
    expect(view.container.textContent).toContain('5/7');
    expect(view.container.textContent).toContain('Stör ej');

    // Channel tabs present in Verktyg-style
    const saljTab = view.getByRole('tab', { name: /sälj/i });
    fireEvent.click(saljTab);

    await waitFor(() => expect(view.container.textContent).toContain('Sälj-AI'));
    expect(view.container.textContent).toContain('Stille loggade +2 sälj idag');
    expect(view.container.textContent).not.toContain('God morgon teamet!');

    // Member opens clean Status popover and switches status to Stör ej; composer only exposes Dela status & Takt
    expect(view.container.textContent).toContain('Dela status');
    expect(view.container.textContent).toContain('Takt');
    expect(view.container.textContent).not.toContain('Fira');
    expect(view.container.querySelector('select[aria-label="Min chattstatus"]')).toBeNull();

    const statusTrigger = view.container.querySelector('button[aria-label="Ändra min status"]') as HTMLButtonElement;
    expect(statusTrigger).toBeTruthy();
    fireEvent.click(statusTrigger);
    const dndBtn = view.getByRole('button', { name: 'Stör ej' });
    fireEvent.click(dndBtn);
    await waitFor(() =>
      expect(postedBodies.some((p) => p.action === 'status' && p.status === 'dnd')).toBe(true),
    );
  });

  it('Shell sidebar includes Kalender under ÖVERSIKT, daily goal badge on Stille profile, and HeroBase03 status in topbar without Focus/Ask AI', async () => {
    mockPathname = '/';
    const today = '2026-11-29';
    const entries = [{ id: 1, seller_username: 'stille', entry_date: today, sales: 5, tb_sek: 2250, hours: 5 }];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            me: SELLER_ME,
            team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries }],
            myEntries: entries,
            monthlyGoals: [],
            activity: [],
            heroBaseStatus: { configured: true, verifiedSyncedDays: 2, hasHourlyData: true, lastSyncedAt: `${today}T10:00:00Z` },
            now: `${today}T10:20:00Z`,
          }),
        ),
      ),
    );

    const view = render(
      <AppProvider user={SELLER_ME}>
        <Shell>
          <div>Innehåll</div>
        </Shell>
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.querySelector('.sidebar-user-goal')?.textContent).toBe('5/7'));
    expect(view.container.querySelector('.sidebar-footer')).toBeTruthy();
    expect(view.container.querySelector('.topbar .topbar-hb-pill.is-connected')?.textContent).toContain('HEROBASE03 · CONNECTED');
    expect(view.container.querySelector('.topbar .ll-topbar-focus-btn')).toBeNull();
    expect(view.container.querySelector('.topbar .ll-topbar-ask-btn')).toBeNull();

    const overviewSection = view.container.querySelectorAll('.nav-section')[0];
    expect(overviewSection?.textContent).toContain('ÖVERSIKT');
    expect(overviewSection?.textContent).toContain('Kalender');
  });
});
