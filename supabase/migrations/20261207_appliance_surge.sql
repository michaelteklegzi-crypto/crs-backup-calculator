-- CRS: per-appliance start-up surge (x running watts). Blank = worked out from the name.
-- Run once in Supabase > SQL Editor. Safe to re-run.
alter table public.appliances_catalog add column if not exists surge_factor numeric;

-- Typical values from inverter/generator sizing guides (compressor & pump motors 4-6x, other motors 2-3x)
update public.appliances_catalog set surge_factor = 5
 where surge_factor is null and name ~* '(fridge|refrigerator|freezer|air ?con|a/c|pump|compressor|chiller)';
update public.appliances_catalog set surge_factor = 3
 where surge_factor is null and name ~* '(washing|blender|grinder|mixer|fan|drill|vacuum)';
