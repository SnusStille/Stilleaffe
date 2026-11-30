import { afterEach, describe, expect, it } from 'vitest';
import { POST as entriesPost } from '@/app/api/entries/route';
import { POST as goalsPost, GET as goalsGet } from '@/app/api/goals/route';
import { POST as monthlyGoalsPost, GET as monthlyGoalsGet } from '@/app/api/monthly-goals/route';
import { GET as herobaseStatusGet } from '@/app/api/herobase/status/route';
import { POST as herobaseSyncPost } from '@/app/api/herobase/sync/route';
import { GET as auditGet } from '@/app/api/audit/route';
import { GET as dataGet } from '@/app/api/data/route';
import { GET as settingsGet, PATCH as settingsPatch } from '@/app/api/settings/route';
import { POST as adventPost } from '@/app/api/advent/route';
import { GET as healthGet } from '@/app/api/health/route';
import { POST as loginPost } from '@/app/api/login/route';

const req = (path: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) =>
  new Request(`http://localhost${path}`, {
    method: init.method || 'GET',
    headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(init.headers || {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

const as = (username: string, role: string) => ({ 'x-user': username, 'x-role': role });

afterEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;
});

describe('anonymous callers are rejected before any database access', () => {
  it('API routes answer 401 with a Swedish error', async () => {
    for (const [name, call] of [
      ['data', () => dataGet(req('/api/data'))],
      ['audit', () => auditGet(req('/api/audit'))],
      ['goals', () => goalsGet(req('/api/goals'))],
      ['monthly-goals', () => monthlyGoalsGet(req('/api/monthly-goals'))],
      ['herobase-status', () => herobaseStatusGet(req('/api/herobase/status'))],
      ['herobase-sync', () => herobaseSyncPost(req('/api/herobase/sync', { method: 'POST', body: {} }))],
      ['settings', () => settingsGet(req('/api/settings'))],
      ['entries', () => entriesPost(req('/api/entries', { method: 'POST', body: { action: 'upsert' } }))],
    ] as const) {
      const res = await call();
      expect(res.status, name).toBe(401);
      const json = await res.json();
      expect(json.error, name).toBe('Inte inloggad');
      expect(res.headers.get('cache-control')).toContain('no-store');
    }
  });

  it('login cannot be tricked by a role in the request body', async () => {
    const res = await loginPost(req('/api/login', { method: 'POST', body: { username: 'affe', password: 'x', role: 'manager' } }));
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.ok).toBeUndefined();
    expect(json.user).toBeUndefined();
  });

  it('health is public but leaks no configuration to anonymous callers', async () => {
    const res = await healthGet(req('/api/health'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.v).toBe('label-lab-2.0');
    expect(json.env).toBeUndefined();
    expect(json.tables).toBeUndefined();
    expect(JSON.stringify(json)).not.toContain('HEROBASE');
  });

  it('deactivated kvist account cannot log in', async () => {
    const res = await loginPost(req('/api/login', { method: 'POST', body: { username: 'kvist', password: 'anything' } }));
    expect(res.status).toBe(401);
  });
});

describe('role & identity checks happen before the database', () => {
  it('managers (affe, fredland) can never write sales entries', async () => {
    for (const manager of ['affe', 'fredland']) {
      const res = await entriesPost(
        req('/api/entries', {
          method: 'POST',
          headers: as(manager, 'manager'),
          body: { action: 'upsert', entry_date: '2026-11-20', sales: 10, tb_sek: 100, seller_username: 'stille' },
        }),
      );
      expect(res.status).toBe(403);
      expect((await res.json()).error).toMatch(/Bara säljaren/);
    }
  });

  it('sellers cannot change another users goals or team monthly goals', async () => {
    const res = await goalsPost(req('/api/goals', { method: 'POST', headers: as('stille', 'seller'), body: { target_username: 'affe', monthly_sales: 1 } }));
    expect(res.status).toBe(403);

    const mgTeam = await monthlyGoalsPost(
      req('/api/monthly-goals', {
        method: 'POST',
        headers: as('stille', 'seller'),
        body: { month_key: '2026-11', scope: 'team', sales_target: 200, tb_target: 80000 },
      }),
    );
    expect(mgTeam.status).toBe(403);

    const mgOther = await monthlyGoalsPost(
      req('/api/monthly-goals', {
        method: 'POST',
        headers: as('stille', 'seller'),
        body: { month_key: '2026-11', scope: 'personal', username: 'affe', sales_target: 200, tb_target: 80000 },
      }),
    );
    expect(mgOther.status).toBe(403);
  });

  it('sellers cannot view HeroBase03 integration status or trigger sync', async () => {
    const st = await herobaseStatusGet(req('/api/herobase/status', { headers: as('stille', 'seller') }));
    expect(st.status).toBe(403);
    const sy = await herobaseSyncPost(req('/api/herobase/sync', { method: 'POST', headers: as('stille', 'seller'), body: {} }));
    expect(sy.status).toBe(403);
  });

  it('a seller with a valid session reaches the storage layer (fails safely without DB config)', async () => {
    const res = await entriesPost(
      req('/api/entries', { method: 'POST', headers: as('stille', 'seller'), body: { action: 'upsert', entry_date: '2026-11-20', sales: 10, tb_sek: 100 } }),
    );
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/Databasen är inte konfigurerad/);
  });

  it('validates input before touching the database', async () => {
    const bad = await entriesPost(
      req('/api/entries', { method: 'POST', headers: as('stille', 'seller'), body: { action: 'upsert', entry_date: '2026-11-xx', sales: -1, tb_sek: 100 } }),
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/Ogiltigt datum/);
  });

  it('seller can save only their own email in /api/settings and /api/advent, never other users', async () => {
    // Seller trying to edit Andreen or Fredland via /api/settings -> 403
    const forbidAffe = await settingsPatch(
      req('/api/settings', {
        method: 'PATCH',
        headers: as('stille', 'seller'),
        body: { username: 'affe', email: 'hack@stilledev.se' },
      }),
    );
    expect(forbidAffe.status).toBe(403);

    // Seller trying to edit Andreen via /api/advent -> 403
    const forbidAdvent = await adventPost(
      req('/api/advent', {
        method: 'POST',
        headers: as('stille', 'seller'),
        body: { action: 'save_recipient_email', username: 'affe', email: 'hack@stilledev.se' },
      }),
    );
    expect(forbidAdvent.status).toBe(403);

    // Seller trying to trigger test email to 'affe' or 'all' -> 403
    const forbidTest = await adventPost(
      req('/api/advent', {
        method: 'POST',
        headers: as('stille', 'seller'),
        body: { action: 'send_test_email', targetUsername: 'all' },
      }),
    );
    expect(forbidTest.status).toBe(403);

    // Seller editing own email passes RBAC (reaches DB layer cleanly -> 503 without DB config, never 403)
    const allowSelf = await settingsPatch(
      req('/api/settings', {
        method: 'PATCH',
        headers: as('stille', 'seller'),
        body: { username: 'stille', email: 'stille@stilledev.se' },
      }),
    );
    expect(allowSelf.status).toBe(503);
  });
});
