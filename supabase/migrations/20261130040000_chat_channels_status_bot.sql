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
