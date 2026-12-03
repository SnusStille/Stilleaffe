-- =====================================================================
-- KÖR MANUELLT i Supabase Dashboard → SQL Editor (i denna ordning).
-- Innehåller exakt de tre migreringar som ligger efter
-- supabase/migrations/20261130030000_smart_goal_planned_hours.sql,
-- som README anger som senast körd. Alla är idempotenta och additiva.
-- Kör gärna varje fil för sig, eller hela filen i ett svep.
-- =====================================================================

-- ----- supabase/migrations/20261130040000_chat_channels_status_bot.sql -----
-- =====================================================================
-- LABEL LAB · CHAT CHANNELS, AI FEED & MEMBER PRESENCE STATUS
-- Idempotent migration adding channel routing, AI bot attribution,
-- and rich member status (Tillgänglig / I samtal / Fokus / Stör ej / Paus).
-- =====================================================================

alter table if exists public.team_chat_messages
  add column if not exists channel text not null default 'allmant',
  add column if not exists bot_name text;

create index if not exists team_chat_channel_id_idx
  on public.team_chat_messages (channel, id desc);

alter table if exists public.team_chat_reads
  add column if not exists status text not null default 'available',
  add column if not exists status_text text not null default '';

-- ----- supabase/migrations/20261202000000_bolagskollen_service.sql -----
-- Bolagskollen som tredje tjänst, med samma modell som Brandkollen och Konsumentkollen.
-- Additiv: befintliga registreringar får null (= ej uppdelat). Inget omkategoriseras.

alter table public.sales_entries
  add column if not exists bolagskollen_sales integer check (bolagskollen_sales is null or bolagskollen_sales >= 0),
  add column if not exists bolagskollen_tb numeric(12,2) check (bolagskollen_tb is null or bolagskollen_tb >= 0);

-- Produktuppdelningen får aldrig överstiga totalsiffrorna (nu för tre tjänster).
alter table public.sales_entries drop constraint if exists sales_entries_split_sales_check;
alter table public.sales_entries add constraint sales_entries_split_sales_check
  check (coalesce(brandkollen_sales, 0) + coalesce(konsumentkollen_sales, 0) + coalesce(bolagskollen_sales, 0) <= sales);

alter table public.sales_entries drop constraint if exists sales_entries_split_tb_check;
alter table public.sales_entries add constraint sales_entries_split_tb_check
  check (coalesce(brandkollen_tb, 0) + coalesce(konsumentkollen_tb, 0) + coalesce(bolagskollen_tb, 0) <= tb_sek + 0.01);

-- ----- supabase/migrations/20261203000000_power_phrases_user_data.sql -----
-- Power Phrases 3.0: personliga formuleringar, senast använda, kopieringar och dagens val.
-- En rad per användare. Servern läser och skriver bara med username från den verifierade sessionen.
-- Additiv: inga befintliga tabeller, manus eller historik ändras.
-- Power Phrases 6.0: Sales DNA (data.dna) och signaler (data.signals) ligger i samma jsonb.
-- Ingen ny kolumn behövs. Sanering sker i lib/power-phrases-data.ts vid läsning och skrivning.

create table if not exists public.power_phrase_user_data (
  username text primary key references public.app_users(username) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.power_phrase_user_data enable row level security;

