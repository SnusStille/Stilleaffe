-- =====================================================================
-- LABEL LAB · THE DAILY MISSION & SMART MONTHLY PACE (2026-11-30)
-- =====================================================================
-- Idempotent migration: kan köras säkert flera gånger utan att påverka
-- befintliga försäljningar, mål, användare eller decemberluckor.
--
-- Innehåll:
--   1. app_users.email              (riktig e-postadress för användarnotiser)
--   2. daily_missions               (permanent låsta arbetsdagsuppdrag mån–fre)
--   3. mission_audit_log            (spårbarhet vid skapande & korrigering)
--   4. mission_email_logs           (idempotent morgonmejl till Andreen + retry)
--   5. Strikt RLS: endast service_role, noll direkt exponering mot klient
-- =====================================================================

-- 1. Valfri e-postadress på befintlig användartabell (aldrig hårdkodad/gissad)
alter table public.app_users
  add column if not exists email text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.app_users'::regclass
      and conname = 'app_users_email_format_check'
  ) then
    alter table public.app_users
      add constraint app_users_email_format_check
      check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
  end if;
end $$;

-- 2. Daily Missions — ett bestämt uppdrag per arbetsdatum & säljare
create table if not exists public.daily_missions (
  id bigserial primary key,
  mission_date date not null,
  seller_username text not null default 'stille' references public.app_users(username) on delete cascade,
  start_hour integer not null check (start_hour >= 10 and start_hour <= 13),
  end_hour integer not null default 17 check (end_hour = 17),
  work_hours integer not null check (work_hours >= 4 and work_hours <= 7),
  sales_target integer not null check (sales_target >= 2 and sales_target <= 5),
  focus_key text not null,
  focus_title text not null,
  focus_description text not null,
  concrete_action text not null,
  challenge_text text not null,
  motivation_line text not null,
  goal_explanation text not null,
  pace_status text not null check (pace_status in ('AHEAD_OF_TARGET', 'ON_TRACK', 'NEEDS_MORE_PACE', 'BEHIND_TARGET')),
  pace_reason text not null default '',
  pace_snapshot jsonb not null default '{}'::jsonb,
  revealed_to_managers_at timestamptz,
  locked_at timestamptz,
  created_by text not null default 'system',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_missions_weekday_check check (extract(isodow from mission_date) between 1 and 5),
  constraint daily_missions_shift_math_check check (end_hour - start_hour = work_hours),
  unique (mission_date, seller_username)
);

create index if not exists daily_missions_date_idx on public.daily_missions (mission_date desc);
create index if not exists daily_missions_seller_date_idx on public.daily_missions (seller_username, mission_date desc);

-- 3. Audit-logg för uppdrag (inga tysta ändringar efter avslöjande)
create table if not exists public.mission_audit_log (
  id bigserial primary key,
  mission_date date not null,
  seller_username text not null default 'stille',
  action text not null check (action in ('create', 'update', 'post_reveal_correction', 'lock', 'reveal')),
  actor_username text not null,
  was_revealed boolean not null default false,
  reason text not null default '',
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists mission_audit_date_idx on public.mission_audit_log (mission_date desc, created_at desc);

-- 4. Logg & atomiskt dubblettskydd för Andreens automatiska 10:00-mejl
create table if not exists public.mission_email_logs (
  id bigserial primary key,
  mission_date date not null,
  delivery_kind text not null default 'daily_cron' check (delivery_kind in ('daily_cron', 'manual_test')),
  recipient_username text not null default 'affe',
  recipient_email text,
  subject text not null default 'Label Lab — Dagens Daily Mission',
  status text not null default 'pending' check (
    status in ('pending', 'sending', 'sent', 'failed', 'skipped_missing_email', 'skipped_unconfigured')
  ),
  attempt_count integer not null default 0,
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Garanterar på DB-nivå att samma arbetsdags automatiska morgonmejl aldrig skickas två gånger
create unique index if not exists mission_email_daily_cron_uidx
  on public.mission_email_logs (mission_date)
  where delivery_kind = 'daily_cron';

create index if not exists mission_email_logs_date_idx
  on public.mission_email_logs (mission_date desc, created_at desc);

-- 5. Updated-at triggers
drop trigger if exists trg_daily_missions_updated on public.daily_missions;
create trigger trg_daily_missions_updated
  before update on public.daily_missions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_mission_email_logs_updated on public.mission_email_logs;
create trigger trg_mission_email_logs_updated
  before update on public.mission_email_logs
  for each row execute function public.set_updated_at();

-- 6. Strikt RLS — aldrig läsbar direkt från anon eller authenticated (all åtkomst server-styrd)
update public.app_users set is_active = false where username = 'kvist';

do $$
declare
  t text;
begin
  foreach t in array array['daily_missions', 'mission_audit_log', 'mission_email_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all privileges on table public.%I to service_role', t);
  end loop;
end $$;

grant usage, select on sequence
  public.daily_missions_id_seq,
  public.mission_audit_log_id_seq,
  public.mission_email_logs_id_seq
to service_role;
