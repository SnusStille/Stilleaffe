-- =====================================================================
-- LABEL LAB · Sales Performance – komplett schema (målversion)
-- ---------------------------------------------------------------------
-- För NYA Supabase-projekt: kör hela filen i SQL Editor.
-- För BEFINTLIGA projekt (Stilleaffe v7/v8): kör
--   supabase/migrations/20261123000000_label_lab_multi_user.sql
-- i stället – den bevarar all historik och är upprepningsbar.
--
-- Lösenord och API-nycklar finns ALDRIG här – endast i Vercel Secrets.
-- =====================================================================

create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_users (
  username text primary key check (username ~ '^[a-z0-9_-]{2,32}$'),
  display_name text not null,
  role text not null check (role in ('seller','manager')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.app_users (username, display_name, role) values
  ('stille',   'Stille',   'seller'),
  ('affe',     'Affe',     'manager'),
  ('fredland', 'Fredland', 'manager')
on conflict (username) do nothing;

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

create table if not exists public.sales_entries (
  id bigint generated always as identity primary key,
  seller_username text not null default 'stille' references public.app_users(username),
  entry_date date not null,
  sales integer not null check (sales >= 0),
  tb_sek numeric(12,2) not null check (tb_sek >= 0),
  hours numeric(4,2) check (hours is null or (hours >= 0 and hours <= 24)),
  calls integer check (calls is null or calls >= 0),
  contacts integer check (contacts is null or contacts >= 0),
  avg_call_minutes numeric(5,2) check (avg_call_minutes is null or (avg_call_minutes >= 0 and avg_call_minutes <= 600)),
  logged_in_minutes integer check (logged_in_minutes is null or logged_in_minutes >= 0),
  active_talk_minutes numeric(8,2) check (active_talk_minutes is null or active_talk_minutes >= 0),
  pause_minutes integer check (pause_minutes is null or pause_minutes >= 0),
  answered_calls integer check (answered_calls is null or answered_calls >= 0),
  unanswered_calls integer check (unanswered_calls is null or unanswered_calls >= 0),
  hourly_sales jsonb,
  herobase_synced_at timestamptz,
  note text,
  rating integer check (rating is null or (rating between 1 and 5)),
  mood text check (mood is null or mood in ('fire','ok','bad','great','tired')),
  tags text[] not null default '{}',
  brandkollen_sales integer check (brandkollen_sales is null or brandkollen_sales >= 0),
  konsumentkollen_sales integer check (konsumentkollen_sales is null or konsumentkollen_sales >= 0),
  brandkollen_tb numeric(12,2) check (brandkollen_tb is null or brandkollen_tb >= 0),
  konsumentkollen_tb numeric(12,2) check (konsumentkollen_tb is null or konsumentkollen_tb >= 0),
  bolagskollen_sales integer check (bolagskollen_sales is null or bolagskollen_sales >= 0),
  bolagskollen_tb numeric(12,2) check (bolagskollen_tb is null or bolagskollen_tb >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_entries_split_sales_check check (coalesce(brandkollen_sales, 0) + coalesce(konsumentkollen_sales, 0) + coalesce(bolagskollen_sales, 0) <= sales),
  constraint sales_entries_split_tb_check check (coalesce(brandkollen_tb, 0) + coalesce(konsumentkollen_tb, 0) + coalesce(bolagskollen_tb, 0) <= tb_sek + 0.01),
  unique (seller_username, entry_date)
);
create index if not exists sales_entries_date_idx on public.sales_entries (entry_date desc);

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
create index if not exists comments_created_idx on public.comments (created_at desc);
create index if not exists comments_author_idx on public.comments (author_username);

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  author text not null default 'system' check (author in ('seller','manager','system')),
  actor_username text references public.app_users(username),
  event text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_created_idx on public.activity_log (created_at desc);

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
create index if not exists sales_audit_created_idx on public.sales_audit (created_at desc);
create index if not exists sales_audit_seller_idx on public.sales_audit (seller_username);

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

create table if not exists public.herobase_user_map (
  herobase_org_code text primary key,
  herobase_username text not null default '',
  herobase_name text not null default '',
  label_username text not null references public.app_users(username) on delete cascade,
  updated_at timestamptz not null default now()
);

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

create table if not exists public.daily_focus (
  id bigserial primary key,
  username text not null references public.app_users(username) on delete cascade,
  focus_date date not null,
  sales_target integer not null check (sales_target >= 0 and sales_target <= 999),
  tb_target numeric(12,2) not null default 0 check (tb_target >= 0),
  goal_text text not null default '',
  focus_area text not null default '',
  reminders_muted boolean not null default false,
  reminder_dismissed_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (username, focus_date)
);
create index if not exists daily_focus_user_date_idx on public.daily_focus (username, focus_date desc);

create table if not exists public.team_chat_messages (
  id bigserial primary key,
  sender_username text not null references public.app_users(username) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  reply_to_id bigint references public.team_chat_messages(id) on delete set null,
  reactions jsonb not null default '{}'::jsonb,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists team_chat_created_idx on public.team_chat_messages (created_at desc);

create table if not exists public.team_chat_reads (
  username text primary key references public.app_users(username) on delete cascade,
  last_read_id bigint not null default 0,
  last_seen_at timestamptz not null default now(),
  typing_at timestamptz,
  muted boolean not null default false,
  updated_at timestamptz not null default now()
);

-- RLS: inga policies för anon/authenticated – servern använder service_role
-- och gör sin egen behörighetskontroll per förfrågan.
alter table public.app_settings       enable row level security;
alter table public.app_users          enable row level security;
alter table public.goals              enable row level security;
alter table public.user_goals         enable row level security;
alter table public.monthly_goals      enable row level security;
alter table public.sales_entries      enable row level security;
alter table public.activity_log       enable row level security;
alter table public.sales_audit        enable row level security;
alter table public.herobase_user_map  enable row level security;
alter table public.herobase_sync_runs enable row level security;
alter table public.advent_progress    enable row level security;
alter table public.advent_overrides   enable row level security;
alter table public.daily_focus        enable row level security;
alter table public.team_chat_messages enable row level security;
alter table public.team_chat_reads    enable row level security;

revoke all on public.app_settings, public.app_users, public.goals, public.user_goals, public.monthly_goals,
              public.sales_entries, public.activity_log, public.sales_audit, public.herobase_user_map,
              public.herobase_sync_runs, public.advent_progress, public.advent_overrides,
              public.daily_focus, public.team_chat_messages, public.team_chat_reads
from anon, authenticated;

grant usage on schema public to service_role;
grant all privileges on table public.app_settings, public.app_users, public.goals, public.user_goals, public.monthly_goals,
                              public.sales_entries, public.activity_log, public.sales_audit, public.herobase_user_map,
                              public.herobase_sync_runs, public.advent_progress, public.advent_overrides,
                              public.daily_focus, public.team_chat_messages, public.team_chat_reads
to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

create or replace function public.set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;
drop trigger if exists trg_sales_set_updated on public.sales_entries;
create trigger trg_sales_set_updated before update on public.sales_entries for each row execute function public.set_updated_at();
drop trigger if exists trg_settings_set_updated on public.app_settings;
create trigger trg_settings_set_updated before update on public.app_settings for each row execute function public.set_updated_at();
drop trigger if exists trg_goals_set_updated on public.user_goals;
create trigger trg_goals_set_updated before update on public.user_goals for each row execute function public.set_updated_at();
drop trigger if exists trg_monthly_goals_set_updated on public.monthly_goals;
create trigger trg_monthly_goals_set_updated before update on public.monthly_goals for each row execute function public.set_updated_at();

-- Power Phrases: personlig data (en rad per användare). Samma som migreringen 20261203000000.
create table if not exists public.power_phrase_user_data (
  username text primary key references public.app_users(username) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.power_phrase_user_data enable row level security;
