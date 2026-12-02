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
