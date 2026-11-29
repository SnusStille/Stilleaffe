-- =====================================================================
-- LABEL LAB · PLATINUM PLATFORM MIGRATION
-- Lägger till:
--   1. daily_focus          (daglig morgon-check-in, mål, fokus & historik)
--   2. team_chat_messages   (realtidsgruppchatt med svar & emoji-reaktioner)
--   3. team_chat_reads      (olästa meddelanden, online- & skrivindikator)
-- Idempotent & bevarar all befintlig historik.
-- =====================================================================

-- 1. Daily Focus (en rad per användare och arbetsdag)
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

-- 2. Team Chat Messages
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
create index if not exists team_chat_sender_idx on public.team_chat_messages (sender_username);

-- 3. Team Chat Read & Presence Cursors
create table if not exists public.team_chat_reads (
  username text primary key references public.app_users(username) on delete cascade,
  last_read_id bigint not null default 0,
  last_seen_at timestamptz not null default now(),
  typing_at timestamptz,
  muted boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 4. Updated-at triggers
drop trigger if exists trg_daily_focus_updated on public.daily_focus;
create trigger trg_daily_focus_updated
  before update on public.daily_focus
  for each row execute function public.set_updated_at();

drop trigger if exists trg_team_chat_reads_updated on public.team_chat_reads;
create trigger trg_team_chat_reads_updated
  before update on public.team_chat_reads
  for each row execute function public.set_updated_at();

-- 5. Strikt RLS + teammedlems-verifiering (stöder både service_role och Supabase Auth JWT)
create or replace function public.is_active_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.app_users u
    where u.is_active = true
      and u.username <> 'kvist'
      and (
        u.username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', '')
        or auth.email() = (u.username || '@labellab.local')
      )
  );
$$;

alter table public.daily_focus        enable row level security;
alter table public.team_chat_messages enable row level security;
alter table public.team_chat_reads    enable row level security;

revoke all on table public.daily_focus, public.team_chat_messages, public.team_chat_reads from anon;
grant select, insert, update, delete on table public.daily_focus, public.team_chat_messages, public.team_chat_reads to authenticated;
grant all privileges on table public.daily_focus, public.team_chat_messages, public.team_chat_reads to service_role;
grant usage, select on sequence public.daily_focus_id_seq, public.team_chat_messages_id_seq to service_role, authenticated;

-- Daily Focus policies: privat per aktiv teammedlem
drop policy if exists "daily_focus_own_select" on public.daily_focus;
create policy "daily_focus_own_select" on public.daily_focus
  for select to authenticated
  using (public.is_active_team_member() and username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', split_part(coalesce(auth.email(), ''), '@', 1)));

drop policy if exists "daily_focus_own_write" on public.daily_focus;
create policy "daily_focus_own_write" on public.daily_focus
  for all to authenticated
  using (public.is_active_team_member() and username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', split_part(coalesce(auth.email(), ''), '@', 1)))
  with check (public.is_active_team_member() and username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', split_part(coalesce(auth.email(), ''), '@', 1)));

-- Team Chat policies: enbart aktiva teammedlemmar kan läsa & skriva i lagchatten
drop policy if exists "team_chat_read" on public.team_chat_messages;
create policy "team_chat_read" on public.team_chat_messages
  for select to authenticated
  using (public.is_active_team_member());

drop policy if exists "team_chat_insert" on public.team_chat_messages;
create policy "team_chat_insert" on public.team_chat_messages
  for insert to authenticated
  with check (
    public.is_active_team_member()
    and sender_username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', split_part(coalesce(auth.email(), ''), '@', 1))
  );

drop policy if exists "team_chat_update" on public.team_chat_messages;
create policy "team_chat_update" on public.team_chat_messages
  for update to authenticated
  using (public.is_active_team_member())
  with check (public.is_active_team_member());

drop policy if exists "team_chat_reads_access" on public.team_chat_reads;
create policy "team_chat_reads_access" on public.team_chat_reads
  for select to authenticated
  using (public.is_active_team_member());

drop policy if exists "team_chat_reads_own_write" on public.team_chat_reads;
create policy "team_chat_reads_own_write" on public.team_chat_reads
  for all to authenticated
  using (public.is_active_team_member() and username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', split_part(coalesce(auth.email(), ''), '@', 1)))
  with check (public.is_active_team_member() and username = coalesce(auth.jwt() -> 'user_metadata' ->> 'username', split_part(coalesce(auth.email(), ''), '@', 1)));

-- Aktivera Supabase Realtime för teamchatten (idempotent)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_chat_messages'
    ) then
      alter publication supabase_realtime add table public.team_chat_messages;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_chat_reads'
    ) then
      alter publication supabase_realtime add table public.team_chat_reads;
    end if;
  end if;
end $$;
