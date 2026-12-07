# Solarman sync (server-only)

These modules use Node's `crypto` and `process.env` secrets (SOLARMAN_APP_ID, SOLARMAN_APP_SECRET) and must run
on a server (a Vercel function in `/api`, a Supabase Edge Function, or a cron job), never in the browser.
They were moved out of `src/` so the website bundle can never include them.
The dashboard only reads synced data from Supabase through `src/integrations/solarman/analytics.js`.
