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
