-- Optional per-hour breakdown synced from HeroBase03 call timestamps (Stockholm timezone).
-- Each key is an hour string "00".."23" mapping to { calls, contacts, sales }.
alter table public.sales_entries
  add column if not exists hourly_sales jsonb;
