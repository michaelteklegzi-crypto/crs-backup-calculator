-- =====================================================================
-- CRS: lock down database access (run once in Supabase > SQL Editor)
--
-- Roles come from each staff user's app_metadata.role ('admin' or 'field').
-- Set a role with, for example:
--   update auth.users
--      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
--    where email = 'you@example.com';
--
-- Public visitors (no login) can only:
--   * submit leads, proposals, site visits and loan applications
--   * read active banks and the appliance catalog
-- Everything else needs a staff login. Solarman tables are server-only.
-- Safe to re-run. Tables that don't exist are skipped.
-- =====================================================================

create or replace function public.crs_role() returns text
language sql stable as $$
  select lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
$$;

create or replace function public.crs_is_staff() returns boolean
language sql stable as $$ select public.crs_role() in ('admin', 'field') $$;

create or replace function public.crs_is_admin() returns boolean
language sql stable as $$ select public.crs_role() = 'admin' $$;

do $$
declare
  t text;
  p record;
  tables text[] := array[
    'leads','proposals','site_visits','loan_applications','banks','appliances_catalog',
    'projects','field_audits','equipment_import_costs','exchange_rates','calculated_unit_costs',
    'solarman_connections','solarman_plants','solarman_devices','solarman_measurements','solarman_sync_jobs'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is null then
      raise notice 'skipping missing table %', t;
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    -- remove every old policy (the old ones allowed public read/update/delete)
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;

  -- Public submissions + staff management
  foreach t in array array['leads','proposals','site_visits','loan_applications'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('create policy "public insert" on public.%I for insert to anon, authenticated with check (true)', t);
    execute format('create policy "staff read" on public.%I for select to authenticated using (public.crs_is_staff())', t);
    execute format('create policy "staff update" on public.%I for update to authenticated using (public.crs_is_staff()) with check (public.crs_is_staff())', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using (public.crs_is_admin())', t);
  end loop;

  -- Banks: public sees active ones; admins manage
  if to_regclass('public.banks') is not null then
    create policy "public read active" on public.banks for select to anon, authenticated using (active = true or public.crs_is_staff());
    create policy "admin write" on public.banks for all to authenticated using (public.crs_is_admin()) with check (public.crs_is_admin());
  end if;

  -- Appliance catalog: public read; admins manage
  if to_regclass('public.appliances_catalog') is not null then
    create policy "public read" on public.appliances_catalog for select to anon, authenticated using (true);
    create policy "admin write" on public.appliances_catalog for all to authenticated using (public.crs_is_admin()) with check (public.crs_is_admin());
  end if;

  -- Staff-only working tables
  foreach t in array array['projects','field_audits'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('create policy "staff read" on public.%I for select to authenticated using (public.crs_is_staff())', t);
    execute format('create policy "staff insert" on public.%I for insert to authenticated with check (public.crs_is_staff())', t);
    execute format('create policy "staff update" on public.%I for update to authenticated using (public.crs_is_staff()) with check (public.crs_is_staff())', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using (public.crs_is_admin())', t);
  end loop;

  -- Pricing: staff read, admins write. Exchange-rate log: staff can add entries.
  foreach t in array array['equipment_import_costs','calculated_unit_costs','exchange_rates'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('create policy "staff read" on public.%I for select to authenticated using (public.crs_is_staff())', t);
    execute format('create policy "admin write" on public.%I for all to authenticated using (public.crs_is_admin()) with check (public.crs_is_admin())', t);
  end loop;
  if to_regclass('public.exchange_rates') is not null then
    create policy "staff insert" on public.exchange_rates for insert to authenticated with check (public.crs_is_staff());
  end if;

  -- Solarman: admins may read synced data; credentials table and all writes are server-only (service role bypasses RLS)
  foreach t in array array['solarman_plants','solarman_devices','solarman_measurements','solarman_sync_jobs'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('create policy "admin read" on public.%I for select to authenticated using (public.crs_is_admin())', t);
  end loop;
end $$;
