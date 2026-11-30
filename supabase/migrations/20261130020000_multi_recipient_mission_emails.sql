-- =====================================================================
-- LABEL LAB · MULTI-RECIPIENT MORNING EMAILS (ANDREEN + STILLE)
-- =====================================================================
-- Idempotent migration: uppdaterar dubblettskyddet på mission_email_logs
-- från (mission_date) till (mission_date, recipient_username) så att
-- både Andreen (affe) och Stille (stille) får varsitt 10:00-mejl.
-- =====================================================================

drop index if exists public.mission_email_daily_cron_uidx;

create unique index if not exists mission_email_daily_cron_uidx
  on public.mission_email_logs (mission_date, recipient_username)
  where delivery_kind = 'daily_cron';

update public.app_users set is_active = false where username = 'kvist';
