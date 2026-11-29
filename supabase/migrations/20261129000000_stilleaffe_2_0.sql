-- ============================================================
-- STILLEAFFE 2.0 — THE DECEMBER TAKEOVER
-- Safe, backwards-compatible migration
-- ============================================================

-- 1. Deactivate Kvist without deleting any historical sales_entries or activity_log
update public.app_users
set is_active = false
where username = 'kvist';

-- Ensure the 3 core team members are active with correct roles
insert into public.app_users (username, display_name, role, is_active)
values
  ('affe', 'Affe', 'manager', true),
  ('fredland', 'Fredland', 'manager', true),
  ('stille', 'Stille', 'seller', true)
on conflict (username) do update
set
  display_name = excluded.display_name,
  role = excluded.role,
  is_active = true;

-- 2. Missions table (Mission Control)
create table if not exists public.missions (
  id bigserial primary key,
  slug text unique not null,
  title text not null,
  description text not null default '',
  metric text not null default 'tb', -- 'tb' | 'sales' | 'days' | 'streak'
  target_value numeric not null default 0,
  start_date date not null,
  end_date date not null,
  scope text not null default 'team', -- 'team' | 'individual'
  assigned_to text references public.app_users(username) on delete set null,
  reward text not null default '',
  status text not null default 'active', -- 'locked' | 'active' | 'completed'
  unlock_after_slug text,
  created_by text references public.app_users(username) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.missions enable row level security;

drop policy if exists "missions_read_all" on public.missions;
create policy "missions_read_all"
  on public.missions for select
  using (true);

drop policy if exists "missions_manager_write" on public.missions;
create policy "missions_manager_write"
  on public.missions for all
  using (
    exists (
      select 1 from public.app_users u
      where u.username = current_setting('request.jwt.claims', true)::json->>'username'
        and u.role = 'manager'
        and u.is_active = true
    )
  );

-- 3. Playbook entries table (Vipo Playbook)
create table if not exists public.playbook_entries (
  id bigserial primary key,
  category text not null, -- 'brandkollen' | 'konsumentkollen' | 'objections' | 'closing' | 'strategy' | 'notes'
  title text not null,
  content text not null,
  tags text[] not null default '{}',
  author_username text references public.app_users(username) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.playbook_entries enable row level security;

drop policy if exists "playbook_read_all" on public.playbook_entries;
create policy "playbook_read_all"
  on public.playbook_entries for select
  using (true);

drop policy if exists "playbook_manager_write" on public.playbook_entries;
create policy "playbook_manager_write"
  on public.playbook_entries for all
  using (
    exists (
      select 1 from public.app_users u
      where u.username = current_setting('request.jwt.claims', true)::json->>'username'
        and u.role = 'manager'
        and u.is_active = true
    )
  );

-- 4. December Takeover config (3 milestone tiers)
create table if not exists public.december_config (
  id int primary key default 1,
  min_target_tb numeric not null default 60000,
  main_target_tb numeric not null default 80000,
  beast_target_tb numeric not null default 100000,
  daily_focus text not null default 'Fokus på högt snitt-TB och konsekvent dagsrytm.',
  updated_by text references public.app_users(username) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.december_config (id, min_target_tb, main_target_tb, beast_target_tb)
values (1, 60000, 80000, 100000)
on conflict (id) do nothing;

alter table public.december_config enable row level security;

drop policy if exists "december_config_read_all" on public.december_config;
create policy "december_config_read_all"
  on public.december_config for select
  using (true);

drop policy if exists "december_config_manager_write" on public.december_config;
create policy "december_config_manager_write"
  on public.december_config for all
  using (
    exists (
      select 1 from public.app_users u
      where u.username = current_setting('request.jwt.claims', true)::json->>'username'
        and u.role = 'manager'
        and u.is_active = true
    )
  );
