#!/usr/bin/env node
// Minimal in-memory PostgREST-compatible mock for local development and E2E checks.
// Implements the subset of the Supabase REST protocol that Label Lab uses
// (select/insert/upsert/update/delete with eq/neq/gte/lte/order/limit/head).
//
//   node scripts/mock-supabase.mjs            # listens on http://127.0.0.1:54321
//
// Point the app at it with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 and
// SUPABASE_SECRET_KEY=mock. Data lives in memory only and is seeded per run.
import http from 'node:http';
import crypto from 'node:crypto';

const now = () => new Date().toISOString();
const monthKey = (d) => d.slice(0, 7);
// Riktig Europe/Stockholm-dag (Intl hanterar sommar/vintertid) — en grov
// "+2h"-approximation gav fel datum 22:00–23:00 UTC och sprängde e2e-gates.
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date());

function seed() {
  const users = [
    { username: 'stille', display_name: 'Stille', role: 'seller', is_active: true, email: null, created_at: now() },
    { username: 'affe', display_name: 'Andreen', role: 'manager', is_active: true, email: null, created_at: now() },
    { username: 'fredland', display_name: 'Fredland', role: 'manager', is_active: true, email: null, created_at: now() },
  ];
  const goals = [{ id: 1, daily_sales: 7, daily_tb: 3000, weekly_sales: 35, weekly_tb: 15000, monthly_sales: 140, monthly_tb: 60000 }];
  const user_goals = [
    { username: 'stille', daily_sales: 7, daily_tb: 3000, weekly_sales: 35, weekly_tb: 15000, monthly_sales: 140, monthly_tb: 60000, updated_at: now() },
  ];
  const mk = (i, seller, date, sales, tb, split, withCalls = false) => ({
    id: i,
    seller_username: seller,
    entry_date: date,
    sales,
    tb_sek: tb,
    hours: 8,
    calls: withCalls ? 42 + (i % 15) : null,
    contacts: withCalls ? 14 + (i % 6) : null,
    avg_call_minutes: withCalls ? 3.4 : null,
    logged_in_minutes: null,
    active_talk_minutes: null,
    pause_minutes: null,
    answered_calls: null,
    unanswered_calls: null,
    herobase_synced_at: null,
    note: `${seller} anteckning ${date}`,
    rating: 4,
    mood: 'great',
    tags: ['telefon'],
    brandkollen_sales: split ? Math.round(sales * 0.4) : null,
    konsumentkollen_sales: split ? Math.round(sales * 0.6) : null,
    brandkollen_tb: split ? Math.round(tb * 0.4) : null,
    konsumentkollen_tb: split ? Math.round(tb * 0.6) : null,
    created_at: now(),
    updated_at: now(),
  });
  // Legacy (unsplit) history for Stille in the previous month + current month with split & optional calls.
  const entries = [];
  let id = 1;
  const prevMonth = monthKey(new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10));
  for (let d = 1; d <= 21; d += 2) entries.push(mk(id++, 'stille', `${prevMonth}-${String(d).padStart(2, '0')}`, 8, 3200, false, false));
  const cur = monthKey(today);
  let n = 0;
  for (let d = 1; d <= 28; d++) {
    const date = `${cur}-${String(d).padStart(2, '0')}`;
    if (date >= today) break;
    const dow = new Date(date + 'T12:00:00Z').getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (n % 6 === 5) { n++; continue; } // some unregistered days
    entries.push(mk(id++, 'stille', date, 6 + (n % 4), 2400 + (n % 4) * 400, true, true));
    n++;
  }
  const comments = [
    { id: 1, author: 'manager', author_username: 'affe', body: 'Bra start på månaden!', entry_date: null, reaction: null, pinned: false, created_at: now() },
    { id: 2, author: 'seller', author_username: 'stille', body: 'Tack!', entry_date: null, reaction: '👍', pinned: true, created_at: now() },
  ];
  const activity_log = [{ id: 1, author: 'seller', actor_username: 'stille', event: 'entry_new', payload: { entry_date: today, sales: 7 }, created_at: now() }];
  const sales_audit = [];
  const achievements = [];
  const guide_overrides = [];
  const app_settings = [];
  const missions = [];
  const playbook_entries = [];
  const december_config = [{ id: 1, min_target_tb: 60000, main_target_tb: 80000, beast_target_tb: 100000, daily_focus: 'Fokus på högt snitt-TB och konsekvent dagsrytm.', updated_at: now() }];
  const advent_progress = [];
  const advent_overrides = [];
  const monthly_goals = [
    // Teamets gemensamma månadsuppdrag — 100 avtal (exakt dagsfördelning sker i lib/team-goal.ts)
    { month_key: cur, scope: 'team', username: '', sales_target: 100, tb_target: 60000, goal_note: 'Fokus på kvalitet i varje avslut.', updated_by: 'affe', updated_at: now() },
    { month_key: cur, scope: 'personal', username: 'stille', sales_target: 140, tb_target: 60000, goal_note: '', updated_by: 'stille', updated_at: now() },
    { month_key: prevMonth, scope: 'team', username: '', sales_target: 130, tb_target: 55000, goal_note: '', updated_by: 'affe', updated_at: now() },
    { month_key: prevMonth, scope: 'personal', username: 'stille', sales_target: 130, tb_target: 55000, goal_note: '', updated_by: 'stille', updated_at: now() },
  ];
  const herobase_user_map = [];
  const herobase_sync_runs = [];
  const daily_focus = [];
  const power_phrase_user_data = [];
  const daily_missions = [];
  const mission_audit_log = [];
  const mission_email_logs = [];
  const ai_coach_threads = [];
  const ai_coach_messages = [];
  const team_chat_messages = [
    { id: 1, sender_username: 'affe', body: 'Välkomna till Team Chat! Nu kör vi en stark slutspurt.', reply_to_id: null, reactions: { '🔥': ['stille'] }, edited_at: null, deleted_at: null, created_at: now() },
  ];
  const team_chat_reads = [
    { username: 'stille', last_read_id: 0, last_seen_at: now(), typing_at: null, muted: false, updated_at: now() },
    { username: 'affe', last_read_id: 1, last_seen_at: now(), typing_at: null, muted: false, updated_at: now() },
  ];
  return { app_users: users, power_phrase_user_data, goals, user_goals, monthly_goals, sales_entries: entries, comments, activity_log, sales_audit, achievements, guide_overrides, app_settings, missions, playbook_entries, december_config, advent_progress, advent_overrides, herobase_user_map, herobase_sync_runs, daily_focus, daily_missions, mission_audit_log, mission_email_logs, ai_coach_threads, ai_coach_messages, team_chat_messages, team_chat_reads };
}

const db = seed();
const authUsers = [];
const hashMockPw = (pw) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 32).toString('hex');
  return `${salt}:${hash}`;
};
const verifyMockPw = (pw, stored) => {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(pw, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
};
const uniques = { power_phrase_user_data: ['username'], sales_entries: ['seller_username', 'entry_date'], app_users: ['username'], user_goals: ['username'], monthly_goals: ['month_key', 'scope', 'username'], goals: ['id'], achievements: ['username', 'key'], guide_overrides: ['id'], app_settings: ['key'], missions: ['slug'], december_config: ['id'], advent_progress: ['username', 'day'], advent_overrides: ['day'], herobase_user_map: ['herobase_org_code'], daily_focus: ['username', 'focus_date'], daily_missions: ['mission_date', 'seller_username'], team_chat_reads: ['username'], ai_coach_threads: ['id'] };

function parse(qs) {
  const out = { filters: [], order: [], select: null, limit: null, offset: null, onConflict: null };
  for (const [k, v] of qs.split('&').filter(Boolean).map((p) => p.split('=').map(decodeURIComponent))) {
    if (k === 'select') out.select = v;
    else if (k === 'order') out.order = v.split(',').map((o) => { const [c, dir] = o.split('.'); return { c, dir: dir || 'asc' }; });
    else if (k === 'limit') out.limit = Number(v);
    else if (k === 'offset') out.offset = Number(v);
    else if (k === 'on_conflict') out.onConflict = v.split(',');
    else if (v === '*') continue;
    else {
      const m = v.match(/^(eq|neq|gt|gte|lt|lte|is)\.(.*)$/s);
      if (m) {
        let val = m[2];
        if (m[1] === 'is') val = val === 'null' ? null : val;
        else if (/^-?\d+(\.\d+)?$/.test(val) && !/^\d{4}-\d{2}-\d{2}/.test(val)) val = Number(val);
        else if (val === 'true' || val === 'false') val = val === 'true';
        out.filters.push({ col: k, op: m[1], val });
      } else {
        const m2 = v.match(/^in\.\((.*)\)$/s);
        if (m2) out.filters.push({ col: k, op: 'in', val: m2[1].split(',').map((x) => (/^-?\d+$/.test(x) ? Number(x) : x.replace(/^"|"$/g, ''))) });
        else out.filters.push({ col: k, op: 'eq', val });
      }
    }
  }
  return out;
}

function matches(row, f) {
  const v = row[f.col];
  switch (f.op) {
    case 'eq': return String(v) === String(f.val) || v === f.val;
    case 'neq': return !(String(v) === String(f.val) || v === f.val);
    case 'gt': return v != null && v > f.val;
    case 'gte': return v != null && v >= f.val;
    case 'lt': return v != null && v < f.val;
    case 'lte': return v != null && v <= f.val;
    case 'is': return (f.val === null ? v == null : v === f.val);
    case 'in': return f.val.some((x) => String(x) === String(v));
    default: return true;
  }
}

function project(row, select) {
  if (!select || select === '*') return { ...row };
  const out = {};
  for (const c of select.split(',')) if (c in row) out[c] = row[c];
  return out;
}

function nextId(table) {
  return (db[table].reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) || 0) + 1;
}

function conflictKey(table, row, cols) {
  return (cols || uniques[table] || []).map((c) => row[c]).join(' ');
}

function applyUpsert(table, rows, resolution) {
  const cols = uniques[table];
  const result = [];
  for (const r of rows) {
    const key = conflictKey(table, r, cols);
    const idx = cols ? db[table].findIndex((x) => conflictKey(table, x, cols) === key) : -1;
    if (idx >= 0) {
      if (resolution === 'ignore-duplicates') { result.push({ ...db[table][idx] }); continue; }
      db[table][idx] = { ...db[table][idx], ...r, ...(table === 'sales_entries' || table.endsWith('goals') || table === 'app_settings' || table === 'guide_overrides' ? { updated_at: now() } : {}) };
      result.push({ ...db[table][idx] });
    } else {
      const row = { ...r };
      if (!('id' in row) || row.id == null) row.id = nextId(table);
      db[table].push(row);
      result.push({ ...row });
    }
  }
  return result;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.replace(/^\/rest\/v1\//, '').split('/');
  const table = parts[0];
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const json = (status, obj, extra = {}) => {
      const payload = obj === null ? '' : JSON.stringify(obj);
      res.writeHead(status, { 'content-type': 'application/json', ...extra });
      res.end(payload);
    };

    // Mock Supabase GoTrue Auth (/auth/v1/*) so server-side Supabase Auth flows work in tests
    if (url.pathname.startsWith('/auth/v1/')) {
      const sub = url.pathname.replace(/^\/auth\/v1\//, '');
      const parsed = body ? (() => { try { return JSON.parse(body); } catch { return {}; } })() : {};
      if (sub === 'token' && req.method === 'POST') {
        const email = String(parsed.email || '').toLowerCase();
        const password = String(parsed.password || '');
        const u = authUsers.find((x) => x.email === email);
        if (!u || !verifyMockPw(password, u._pw)) {
          return json(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', message: 'Invalid login credentials' });
        }
        const safeUser = { id: u.id, email: u.email, user_metadata: u.user_metadata, created_at: u.created_at };
        return json(200, { access_token: 'mock-access-' + u.id, token_type: 'bearer', expires_in: 3600, refresh_token: 'mock-refresh-' + u.id, user: safeUser });
      }
      if (sub === 'admin/users' && req.method === 'GET') {
        return json(200, { users: authUsers.map((u) => ({ id: u.id, email: u.email, user_metadata: u.user_metadata, created_at: u.created_at })), aud: 'authenticated', nextPage: null, lastPage: 1, total: authUsers.length });
      }
      if (sub === 'admin/users' && req.method === 'POST') {
        const email = String(parsed.email || '').toLowerCase();
        if (authUsers.some((u) => u.email === email)) {
          return json(422, { message: 'User already registered', error: 'User already registered' });
        }
        const created = { id: crypto.randomUUID(), email, user_metadata: parsed.user_metadata || {}, _pw: hashMockPw(String(parsed.password || '')), created_at: now() };
        authUsers.push(created);
        return json(200, { user: { id: created.id, email: created.email, user_metadata: created.user_metadata, created_at: created.created_at } });
      }
      if (sub.startsWith('admin/users/') && req.method === 'PUT') {
        const uid = sub.slice('admin/users/'.length);
        const u = authUsers.find((x) => x.id === uid);
        if (!u) return json(404, { message: 'User not found' });
        if (parsed.password) u._pw = hashMockPw(String(parsed.password));
        if (parsed.user_metadata) u.user_metadata = { ...u.user_metadata, ...parsed.user_metadata };
        return json(200, { user: { id: u.id, email: u.email, user_metadata: u.user_metadata, created_at: u.created_at } });
      }
      return json(404, { message: 'Mock auth endpoint not found: ' + sub });
    }

    if (!url.pathname.startsWith('/rest/v1/') || !(table in db)) return json(404, { code: '42P01', message: `relation "${table}" does not exist` });
    const q = parse(url.search.slice(1));
    const prefer = req.headers.prefer || '';
    const accept = req.headers.accept || '';
    const wantsObject = accept.includes('vnd.pgrst.object');
    let rows = db[table].filter((r) => q.filters.every((f) => matches(r, f)));
    for (const o of [...q.order].reverse()) rows = [...rows].sort((a, b) => {
      const av = a[o.c], bv = b[o.c];
      const cmp = av == null ? -1 : bv == null ? 1 : av > bv ? 1 : av < bv ? -1 : 0;
      return o.dir === 'desc' ? -cmp : cmp;
    });
    if (q.offset) rows = rows.slice(q.offset);
    if (q.limit) rows = rows.slice(0, q.limit);
    else if (req.headers.range) { const m = req.headers.range.match(/(\d+)-(\d+)/); if (m) rows = rows.slice(Number(m[1]), Number(m[2]) + 1); }

    try {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` });
        return res.end();
      }
      if (req.method === 'GET') {
        const data = rows.map((r) => project(r, q.select));
        if (wantsObject) return data.length === 1 ? json(200, data[0]) : json(406, { code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'JSON object requested, multiple (or no) rows returned' });
        return json(200, data);
      }
      if (req.method === 'POST') {
        let payload = body ? JSON.parse(body) : [];
        if (!Array.isArray(payload)) payload = [payload];
        const resolution = prefer.includes('ignore-duplicates') ? 'ignore-duplicates' : prefer.includes('merge-duplicates') ? 'merge-duplicates' : null;
        let result;
        if (resolution) result = applyUpsert(table, payload, resolution);
        else {
          result = payload.map((r) => {
            const key = conflictKey(table, r, uniques[table]);
            if (uniques[table] && db[table].some((x) => conflictKey(table, x, uniques[table]) === key)) {
              throw Object.assign(new Error('duplicate key value violates unique constraint'), { status: 409, code: '23505' });
            }
            const row = { ...r };
            if (!('id' in row) || row.id == null) row.id = nextId(table);
            db[table].push(row);
            return { ...row };
          });
        }
        if (prefer.includes('return=representation')) {
          if (wantsObject) return result.length === 1 ? json(201, result[0]) : json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
          return json(201, result);
        }
        res.writeHead(201); return res.end();
      }
      if (req.method === 'PATCH') {
        const patch = body ? JSON.parse(body) : {};
        const updated = rows.map((r) => { Object.assign(r, patch); if ('updated_at' in r) r.updated_at = now(); return { ...r }; });
        return prefer.includes('return=representation') ? json(200, wantsObject ? updated[0] : updated) : (res.writeHead(204), res.end());
      }
      if (req.method === 'DELETE') {
        const del = rows.map((r) => ({ ...r }));
        for (const r of del) db[table].splice(db[table].indexOf(r), 1);
        return prefer.includes('return=representation') ? json(200, del) : (res.writeHead(204), res.end());
      }
      return json(405, { code: '405', message: 'method not allowed' });
    } catch (e) {
      return json(e.status || 400, { code: e.code || 'XX000', message: e.message, details: null, hint: null });
    }
  });
});

const port = Number(process.env.MOCK_SUPABASE_PORT || 54321);
server.listen(port, '127.0.0.1', () => {
  console.log(`[mock-supabase] listening on http://127.0.0.1:${port}/rest/v1  (today=${today})`);
});
