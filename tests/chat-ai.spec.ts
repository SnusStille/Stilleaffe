import { describe, expect, it, vi } from 'vitest';

const today = new Date().toISOString().slice(0, 10);

vi.mock('@/lib/secrets', () => ({
  admin: () => ({
    from: () => ({
      select: () => ({
        gte: () => ({
          lte: async () => ({
            data: [
              {
                seller_username: 'stille',
                entry_date: today,
                sales: 4,
                tb_sek: 1800,
                calls: 30,
                contacts: 12,
                hours: 4,
              },
            ],
            error: null,
          }),
        }),
      }),
    }),
  }),
}));

vi.mock('@/lib/users', () => ({
  getUser: async () => ({ username: 'stille', display_name: 'Stille', role: 'seller' }),
  getAllGoals: async () => ({
    stille: {
      daily_sales: 7,
      daily_tb: 3500,
      weekly_sales: 35,
      weekly_tb: 17500,
      monthly_sales: 140,
      monthly_tb: 70000,
      planned_hours: 140,
      updated_at: '',
    },
  }),
}));

vi.mock('@/lib/ai-coach-server', () => ({
  getKeys: async () => [],
  getAnthropicModelCandidates: () => [],
}));

import { generateChatBotReply } from '@/lib/chat-ai';

describe('Chat AI helper', () => {
  it('generates deterministic fallback AI chat replies for @AI prompts without API key', async () => {
    const reply = await generateChatBotReply({
      requesterUsername: 'stille',
      channel: 'mal',
      prompt: 'Hur ligger vi till idag?',
    });
    expect(typeof reply).toBe('string');
    expect(reply).toContain('MÅLPULS');
    expect(reply).toContain('4/7');
  });
});
