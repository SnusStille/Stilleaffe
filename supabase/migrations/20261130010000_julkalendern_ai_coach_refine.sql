-- =====================================================================
-- LABEL LAB · JULKALENDERN & AI COACH REFINEMENT (2026-11-30)
-- =====================================================================
-- Idempotent migration: säker att köra flera gånger utan att påverka
-- befintliga försäljningar, mål, användare eller historik.
--
-- Innehåll:
--   1. daily_missions.opened_by_seller_at (spårar när Stille öppnat luckan)
--   2. SQL-funktioner + strikt RLS för Julkalendern (Mån–Fre + 10:00 Stockholm)
--   3. Säker vy public.visible_daily_missions
--   4. ai_coach_threads & ai_coach_messages med strikt per-användare RLS
-- =====================================================================

-- 1. Kolumn för när säljaren öppnat sin lucka i Julkalendern
alter table public.daily_missions
  add column if not exists opened_by_seller_at timestamptz;

create index if not exists daily_missions_opened_idx
  on public.daily_missions (seller_username, mission_date desc)
  where opened_by_seller_at is not null;

-- Säkerställ att Kvist förblir inaktiverad
update public.app_users set is_active = false where username = 'kvist';

-- 2. Hjälpfunktioner för aktiv teammedlem, användarnamn & Julkalenderns 10:00-spärr
create or replace function public.current_app_username() returns text
language sql stable security definer set search_path = public as $$
  select u.username
  from public.app_users u
  where u.is_active = true
    and u.username <> 'kvist'
    and (
      u.username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', '')
      or auth.email() = (u.username || '@labellab.local')
      or (u.email is not null and lower(u.email) = lower(coalesce(auth.email(), '')))
    )
  limit 1;
$$;

create or replace function public.next_workday_date(p_from date) returns date
language plpgsql immutable as $$
declare
  d date := p_from + 1;
begin
  while extract(isodow from d) in (6, 7) loop
    d := d + 1;
  end loop;
  return d;
end;
$$;

create or replace function public.can_view_daily_mission(
  p_mission_date date,
  p_seller_username text
) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_user text;
  v_role text;
  v_now_sthlm timestamp;
  v_today date;
  v_hour int;
begin
  if extract(isodow from p_mission_date) not between 1 and 5 then
    return false;
  end if;

  v_user := public.current_app_username();
  if v_user is null then
    return false;
  end if;

  select u.role into v_role
  from public.app_users u
  where u.username = v_user
    and u.is_active = true
    and u.username <> 'kvist'
  limit 1;

  if v_role is null then
    return false;
  end if;

  v_now_sthlm := now() at time zone 'Europe/Stockholm';
  v_today := v_now_sthlm::date;
  v_hour := extract(hour from v_now_sthlm)::int;

  if v_role = 'seller' then
    -- Säljare får endast se sin egen lucka upp till 1 arbetsdag i förväg (mån–fre)
    return p_seller_username = v_user
      and p_mission_date <= public.next_workday_date(v_today);
  end if;

  if v_role = 'manager' then
    -- Chefer (Fredland & Andreen) ser aldrig framtida luckor eller dagens lucka före 10:00 svensk tid
    if p_mission_date < v_today then
      return true;
    elsif p_mission_date = v_today then
      return v_hour >= 10;
    else
      return false;
    end if;
  end if;

  return false;
end;
$$;

-- Strikt RLS-skydd på daily_missions (både serverns service_role och ev. authenticated JWT)
alter table public.daily_missions enable row level security;
revoke all on table public.daily_missions from anon, authenticated;
grant all privileges on table public.daily_missions to service_role;
grant select on table public.daily_missions to authenticated;

drop policy if exists "daily_missions_service_all" on public.daily_missions;
create policy "daily_missions_service_all" on public.daily_missions
  for all to service_role
  using (true)
  with check (true);

drop policy if exists "daily_missions_authenticated_rls" on public.daily_missions;
create policy "daily_missions_authenticated_rls" on public.daily_missions
  for select to authenticated
  using (public.can_view_daily_mission(mission_date, seller_username));

-- Säker vy för läsning med security_invoker = true (respekterar alltid RLS + 10:00-regeln)
create or replace view public.visible_daily_missions
with (security_invoker = true) as
select
  id,
  mission_date,
  seller_username,
  start_hour,
  end_hour,
  work_hours,
  sales_target,
  focus_key,
  focus_title,
  focus_description,
  concrete_action,
  opened_by_seller_at,
  revealed_to_managers_at,
  locked_at,
  created_at,
  updated_at
from public.daily_missions
where public.can_view_daily_mission(mission_date, seller_username);

grant select on public.visible_daily_missions to authenticated, service_role;

-- 3. AI Coach konversationer & meddelanden (strikt isolerade per användare)
create table if not exists public.ai_coach_threads (
  id text primary key,
  owner_username text not null references public.app_users(username) on delete cascade,
  title text not null default 'Ny AI Coach-chatt' check (char_length(title) between 1 and 160),
  subject_scope text not null default 'self',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_coach_threads_owner_updated_idx
  on public.ai_coach_threads (owner_username, updated_at desc);

create table if not exists public.ai_coach_messages (
  id bigserial primary key,
  thread_id text not null references public.ai_coach_threads(id) on delete cascade,
  owner_username text not null references public.app_users(username) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'error')),
  content text not null check (char_length(content) between 1 and 24000),
  model text,
  created_at timestamptz not null default now()
);

create index if not exists ai_coach_messages_thread_created_idx
  on public.ai_coach_messages (thread_id, created_at asc);

create index if not exists ai_coach_messages_owner_idx
  on public.ai_coach_messages (owner_username, created_at desc);

drop trigger if exists trg_ai_coach_threads_updated on public.ai_coach_threads;
create trigger trg_ai_coach_threads_updated
  before update on public.ai_coach_threads
  for each row execute function public.set_updated_at();

alter table public.ai_coach_threads enable row level security;
alter table public.ai_coach_messages enable row level security;

revoke all on table public.ai_coach_threads, public.ai_coach_messages from anon;
grant select, insert, update, delete on table public.ai_coach_threads, public.ai_coach_messages to authenticated;
grant all privileges on table public.ai_coach_threads, public.ai_coach_messages to service_role;
grant usage, select on sequence public.ai_coach_messages_id_seq to service_role, authenticated;

drop policy if exists "ai_coach_threads_own_select" on public.ai_coach_threads;
create policy "ai_coach_threads_own_select" on public.ai_coach_threads
  for select to authenticated
  using (owner_username = public.current_app_username());

drop policy if exists "ai_coach_threads_own_write" on public.ai_coach_threads;
create policy "ai_coach_threads_own_write" on public.ai_coach_threads
  for all to authenticated
  using (owner_username = public.current_app_username())
  with check (owner_username = public.current_app_username());

drop policy if exists "ai_coach_messages_own_select" on public.ai_coach_messages;
create policy "ai_coach_messages_own_select" on public.ai_coach_messages
  for select to authenticated
  using (owner_username = public.current_app_username());

drop policy if exists "ai_coach_messages_own_write" on public.ai_coach_messages;
create policy "ai_coach_messages_own_write" on public.ai_coach_messages
  for all to authenticated
  using (owner_username = public.current_app_username())
  with check (
    owner_username = public.current_app_username()
    and exists (
      select 1 from public.ai_coach_threads t
      where t.id = thread_id and t.owner_username = public.current_app_username()
    )
  );
