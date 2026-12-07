# Legacy setup scripts

These created the original tables. **Do not re-run their policy sections**: they open tables to the public
(`USING (true)`). Access rules now come from `supabase/migrations/20261207_secure_rls.sql`.

For a brand-new Supabase project: run the table parts of these scripts once, then every file in
`supabase/migrations/` in name order.
