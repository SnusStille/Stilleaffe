-- Label Lab — Update display name for account 'affe' to 'Andreen'
-- Account username ('affe'), credentials, roles, and foreign keys remain unchanged.
update public.app_users
set display_name = 'Andreen'
where username = 'affe' and display_name <> 'Andreen';
