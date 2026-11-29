-- ============================================================
-- STILLEAFFE — THE DECEMBER ADVENT EXPERIENCE (DEC 1–24, 2026)
-- ============================================================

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

alter table public.advent_progress enable row level security;

drop policy if exists "advent_progress_read_all" on public.advent_progress;
create policy "advent_progress_read_all"
  on public.advent_progress for select
  using (true);

drop policy if exists "advent_progress_write_own" on public.advent_progress;
create policy "advent_progress_write_own"
  on public.advent_progress for all
  using (
    username = current_setting('request.jwt.claims', true)::json->>'username'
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

alter table public.advent_overrides enable row level security;

drop policy if exists "advent_overrides_read_all" on public.advent_overrides;
create policy "advent_overrides_read_all"
  on public.advent_overrides for select
  using (true);

drop policy if exists "advent_overrides_manager_write" on public.advent_overrides;
create policy "advent_overrides_manager_write"
  on public.advent_overrides for all
  using (
    exists (
      select 1 from public.app_users u
      where u.username = current_setting('request.jwt.claims', true)::json->>'username'
        and u.role = 'manager'
        and u.is_active = true
    )
  );
