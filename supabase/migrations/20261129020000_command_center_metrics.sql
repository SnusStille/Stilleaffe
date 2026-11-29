-- =====================================================================
-- LABEL LAB · Sales Command Center 2.0
-- Idempotent migration:
--   1. Add optional activity columns to sales_entries (null = unlogged)
--   2. Keep kvist deactivated while preserving all historical data
--   3. Harden RLS policies across 2.0 & advent tables (service_role only)
-- =====================================================================

-- 1. Optional activity columns on sales_entries (never fabricated as 0)
alter table public.sales_entries
  add column if not exists calls integer check (calls is null or calls >= 0),
  add column if not exists contacts integer check (contacts is null or contacts >= 0),
  add column if not exists avg_call_minutes numeric(5,2) check (avg_call_minutes is null or (avg_call_minutes >= 0 and avg_call_minutes <= 600));

-- 2. Ensure kvist stays deactivated without removing any historical records
update public.app_users
set is_active = false
where username = 'kvist';

-- 3. Harden RLS on 2.0 & advent tables to match core Label Lab security model
do $$
declare
  t text;
begin
  foreach t in array array['missions', 'playbook_entries', 'december_config', 'advent_progress', 'advent_overrides']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on table public.%I from anon, authenticated', t);
      execute format('grant all privileges on table public.%I to service_role', t);
    end if;
  end loop;
end $$;

drop policy if exists "missions_read_all" on public.missions;
drop policy if exists "missions_manager_write" on public.missions;
drop policy if exists "playbook_read_all" on public.playbook_entries;
drop policy if exists "playbook_manager_write" on public.playbook_entries;
drop policy if exists "december_config_read_all" on public.december_config;
drop policy if exists "december_config_manager_write" on public.december_config;
drop policy if exists "advent_progress_read_all" on public.advent_progress;
drop policy if exists "advent_progress_write" on public.advent_progress;
drop policy if exists "advent_overrides_read_all" on public.advent_overrides;
drop policy if exists "advent_overrides_write" on public.advent_overrides;
