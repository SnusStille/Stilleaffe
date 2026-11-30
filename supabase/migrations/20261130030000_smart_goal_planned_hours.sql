-- Label Lab Evolution Protocol: optional planned monthly work hours per goal
alter table public.user_goals
  add column if not exists planned_hours numeric(6,1) check (planned_hours is null or (planned_hours >= 0 and planned_hours <= 744));

alter table public.monthly_goals
  add column if not exists planned_hours numeric(6,1) check (planned_hours is null or (planned_hours >= 0 and planned_hours <= 744));
