-- =====================================================================
-- LABEL LAB · Less Is More: Månadsmål & HeroBase03 Integration
-- =====================================================================
-- Idempotent, upprepningsbar migration för Supabase SQL Editor.
-- Säkerställer:
--   1) Permanent historik per månad & år via `public.monthly_goals`
--   2) HeroBase03-telemetri på `public.sales_entries`
--   3) Användarmappning & synklogg för HeroBase03 (`herobase_user_map`, `herobase_sync_runs`)
--   4) Strikt RLS (endast `service_role`, noll exponering mot anon/authenticated)
-- =====================================================================

-- 1. Permanent månadssparade mål (team + personliga) per YYYY-MM
create table if not exists public.monthly_goals (
  month_key text not null check (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  scope text not null check (scope in ('team', 'personal')),
  username text not null default '',
  sales_target integer not null default 0 check (sales_target >= 0),
  tb_target numeric(12,2) not null default 0 check (tb_target >= 0),
  goal_note text not null default '',
  updated_by text references public.app_users(username) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (month_key, scope, username)
);

create index if not exists monthly_goals_month_idx on public.monthly_goals (month_key desc);

-- Seed innevarande månads baseline från user_goals om den inte redan finns
insert into public.monthly_goals (month_key, scope, username, sales_target, tb_target, goal_note)
select
  to_char((now() at time zone 'Europe/Stockholm'), 'YYYY-MM') as month_key,
  'personal' as scope,
  ug.username,
  ug.monthly_sales,
  ug.monthly_tb,
  ''
from public.user_goals ug
join public.app_users u on u.username = ug.username and u.is_active = true
on conflict (month_key, scope, username) do nothing;

insert into public.monthly_goals (month_key, scope, username, sales_target, tb_target, goal_note)
select
  to_char((now() at time zone 'Europe/Stockholm'), 'YYYY-MM') as month_key,
  'team' as scope,
  '' as username,
  coalesce(sum(ug.monthly_sales), 140),
  coalesce(sum(ug.monthly_tb), 60000),
  ''
from public.user_goals ug
join public.app_users u on u.username = ug.username and u.is_active = true and u.role = 'seller'
on conflict (month_key, scope, username) do nothing;

-- 2. HeroBase03-kolumner på sales_entries (valfria fält som aldrig skriver över manuella om null)
alter table public.sales_entries
  add column if not exists logged_in_minutes integer check (logged_in_minutes is null or logged_in_minutes >= 0),
  add column if not exists active_talk_minutes numeric(8,2) check (active_talk_minutes is null or active_talk_minutes >= 0),
  add column if not exists pause_minutes integer check (pause_minutes is null or pause_minutes >= 0),
  add column if not exists answered_calls integer check (answered_calls is null or answered_calls >= 0),
  add column if not exists unanswered_calls integer check (unanswered_calls is null or unanswered_calls >= 0),
  add column if not exists herobase_synced_at timestamptz;

-- 3. Mappning mellan HeroBase OrgCode/Användare och Label Lab-konto
create table if not exists public.herobase_user_map (
  herobase_org_code text primary key,
  herobase_username text not null default '',
  herobase_name text not null default '',
  label_username text not null references public.app_users(username) on delete cascade,
  updated_at timestamptz not null default now()
);

-- 4. Logg över synkkörningar och webhooks från HeroBase03
create table if not exists public.herobase_sync_runs (
  id bigserial primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  triggered_by text references public.app_users(username) on delete set null,
  source text not null default 'manual' check (source in ('manual', 'cron', 'webhook')),
  period_start date,
  period_end date,
  status text not null default 'running' check (status in ('running', 'ok', 'error')),
  calls_fetched integer not null default 0,
  leads_fetched integer not null default 0,
  days_updated integer not null default 0,
  message text
);

create index if not exists herobase_sync_runs_started_idx on public.herobase_sync_runs (started_at desc);

-- 5. Säkerställ att Julkalendern finns kvar och är skyddad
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

-- 6. Lås kvist inaktiv & skydda alla tabeller med strikt service_role-RLS
update public.app_users set is_active = false where username = 'kvist';

do $$
declare
  t text;
begin
  foreach t in array array[
    'app_settings', 'app_users', 'goals', 'user_goals', 'monthly_goals',
    'sales_entries', 'activity_log', 'sales_audit',
    'advent_progress', 'advent_overrides',
    'herobase_user_map', 'herobase_sync_runs'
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
