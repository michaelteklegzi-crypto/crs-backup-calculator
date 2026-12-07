-- =====================================================================
-- CRS: shared settings (prices, engineering constants)
-- Run once in Supabase > SQL Editor. Safe to re-run.
-- Everyone can read the settings (the calculator needs them); only admins can change them.
-- Requires 20261207_secure_rls.sql (for public.crs_is_admin()).
-- =====================================================================
create table if not exists public.app_settings (
  id text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.app_settings enable row level security;

drop policy if exists "public read" on public.app_settings;
drop policy if exists "admin write" on public.app_settings;
create policy "public read" on public.app_settings for select to anon, authenticated using (true);
create policy "admin write" on public.app_settings for all to authenticated
  using (public.crs_is_admin()) with check (public.crs_is_admin());
