-- =====================================================================
-- LABEL LAB · COMPLETE PRODUCTION SYNC (v1 -> v4.0 Obsidian Command)
-- Helt idempotent: kan köras säkert på befintlig Stilleaffe-databas
-- utan att förlora någon historisk data.
-- =====================================================================

-- 1. Aktiva användare (bevara historik för kvist men spärra inloggning)
create table if not exists public.app_users (
  username text primary key check (username ~ '^[a-z0-9_-]{2,32}$'),
  display_name text not null,
  role text not null check (role in ('seller','manager')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.app_users (username, display_name, role, is_active) values
  ('stille',   'Stille',   'seller',  true),
  ('affe',     'Affe',     'manager', true),
  ('fredland', 'Fredland', 'manager', true)
on conflict (username) do update
set
  display_name = excluded.display_name,
  role         = excluded.role,
  is_active    = true;

update public.app_users
set is_active = false
where username = 'kvist';

-- 2. Mål
create table if not exists public.goals (
  id integer primary key check (id = 1),
  daily_sales integer not null default 7,
  daily_tb numeric(12,2) not null default 3000,
  monthly_sales integer not null default 140,
  monthly_tb numeric(12,2) not null default 60000,
  weekly_sales integer default 35,
  weekly_tb numeric(12,2) default 15000
);
insert into public.goals (id, daily_sales, daily_tb, weekly_sales, weekly_tb, monthly_sales, monthly_tb)
values (1, 7, 3000, 35, 15000, 140, 60000) on conflict (id) do nothing;

create table if not exists public.user_goals (
  username text primary key references public.app_users(username) on delete cascade,
  daily_sales integer not null default 7 check (daily_sales >= 0),
  daily_tb numeric(12,2) not null default 3000 check (daily_tb >= 0),
  weekly_sales integer not null default 35 check (weekly_sales >= 0),
  weekly_tb numeric(12,2) not null default 15000 check (weekly_tb >= 0),
  monthly_sales integer not null default 140 check (monthly_sales >= 0),
  monthly_tb numeric(12,2) not null default 60000 check (monthly_tb >= 0),
  updated_at timestamptz not null default now()
);
insert into public.user_goals (username) values ('stille') on conflict (username) do nothing;

-- 3. Dagliga sälj- & aktivitetsregistreringar (null = ej loggat, aldrig noll)
alter table public.sales_entries
  add column if not exists hours numeric(4,2) check (hours is null or (hours >= 0 and hours <= 24)),
  add column if not exists calls integer check (calls is null or calls >= 0),
  add column if not exists contacts integer check (contacts is null or contacts >= 0),
  add column if not exists avg_call_minutes numeric(5,2) check (avg_call_minutes is null or (avg_call_minutes >= 0 and avg_call_minutes <= 600)),
  add column if not exists note text,
  add column if not exists rating integer check (rating is null or (rating between 1 and 5)),
  add column if not exists mood text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists brandkollen_sales integer check (brandkollen_sales is null or brandkollen_sales >= 0),
  add column if not exists konsumentkollen_sales integer check (konsumentkollen_sales is null or konsumentkollen_sales >= 0),
  add column if not exists brandkollen_tb numeric(12,2) check (brandkollen_tb is null or brandkollen_tb >= 0),
  add column if not exists konsumentkollen_tb numeric(12,2) check (konsumentkollen_tb is null or konsumentkollen_tb >= 0);

create index if not exists sales_entries_date_idx on public.sales_entries (entry_date desc);

-- 4. Övriga kärntabeller (om de saknas)
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.comments (
  id bigint generated always as identity primary key,
  author text not null default 'seller' check (author in ('seller','manager')),
  author_username text not null default 'stille' references public.app_users(username),
  entry_date date,
  body text not null check (char_length(body) between 1 and 2000),
  reaction text,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  author text not null default 'system' check (author in ('seller','manager','system')),
  actor_username text references public.app_users(username),
  event text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sales_audit (
  id bigint generated always as identity primary key,
  entry_date date not null,
  action text not null check (action in ('create','update','delete')),
  author text not null default 'seller',
  actor_username text references public.app_users(username),
  seller_username text references public.app_users(username),
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.achievements (
  username text not null references public.app_users(username) on delete cascade,
  key text not null,
  unlocked_at timestamptz not null default now(),
  primary key (username, key)
);

create table if not exists public.guide_overrides (
  id text primary key,
  body jsonb not null,
  updated_by text references public.app_users(username) on delete set null,
  updated_at timestamptz not null default now()
);

-- 5. Missions, Playbook, December Takeover & Adventskalender
create table if not exists public.missions (
  id bigserial primary key,
  slug text unique not null,
  title text not null,
  description text not null default '',
  metric text not null default 'tb',
  target_value numeric not null default 0,
  start_date date not null,
  end_date date not null,
  scope text not null default 'team',
  assigned_to text references public.app_users(username) on delete set null,
  reward text not null default '',
  status text not null default 'active',
  unlock_after_slug text,
  created_by text references public.app_users(username) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.playbook_entries (
  id bigserial primary key,
  category text not null,
  title text not null,
  content text not null,
  tags text[] not null default '{}',
  author_username text references public.app_users(username) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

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

create table if not exists public.advent_progress (
  id bigserial primary key,
  username text not null references public.app_users(username) on delete cascade,
  day int not null check (day >= 1 and day <= 24),
  opened_at timestamptz not null default now(),
  completed_at timestamptz,
  points int not null default 0,
  answer text,
  unique (username, day)
);

create table if not exists public.advent_overrides (
  day int primary key check (day >= 1 and day <= 24),
  title text,
  prompt text,
  points int,
  reward_text text,
  updated_by text references public.app_users(username) on delete set null,
  updated_at timestamptz not null default now()
);

-- 6. Strikt RLS (endast service_role från Next.js-servern, noll exponering mot anon/authenticated)
do $$
declare
  t text;
begin
  foreach t in array array[
    'app_settings', 'app_users', 'goals', 'user_goals', 'sales_entries',
    'comments', 'activity_log', 'sales_audit', 'achievements', 'guide_overrides',
    'missions', 'playbook_entries', 'december_config', 'advent_progress', 'advent_overrides'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on table public.%I from anon, authenticated', t);
      execute format('grant all privileges on table public.%I to service_role', t);
    end if;
  end loop;
end $$;

grant usage on schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- Rensa eventuella öppna policies från tidigare 2.0-migrering
drop policy if exists "missions_read_all" on public.missions;
drop policy if exists "missions_manager_write" on public.missions;
drop policy if exists "playbook_read_all" on public.playbook_entries;
drop policy if exists "playbook_manager_write" on public.playbook_entries;
drop policy if exists "december_config_read_all" on public.december_config;
drop policy if exists "december_config_manager_write" on public.december_config;
drop policy if exists "advent_progress_read_all" on public.advent_progress;
drop policy if exists "advent_progress_write" on public.advent_progress;
drop policy if exists "advent_progress_write_own" on public.advent_progress;
drop policy if exists "advent_overrides_read_all" on public.advent_overrides;
drop policy if exists "advent_overrides_write" on public.advent_overrides;
drop policy if exists "advent_overrides_manager_write" on public.advent_overrides;
