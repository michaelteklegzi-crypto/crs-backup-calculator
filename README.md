# CRS Backup Power & Finance Calculator

Sizing and financing tool for **Climate Resilient Solutions (CRS)** backup power systems.
Live at https://crs-backup-calculator.vercel.app

## What it does
- **Load builder**: presets and an appliance catalog; daily hours, duty cycle, start-up surge, and which appliances run during an outage
- **Two system types**: Solar + Battery, or Battery only (grid-charged)
- **Any location**: search a place or use the device's location; monthly sun hours and temperature come from NASA POWER
- **Sizing**: battery (outage energy, depth of discharge, ageing), inverter (continuous + motor start), PV (itemised losses + heat)
- **24-hour check**: solar, load and battery through a chosen outage window
- **Finance**: 15-year comparison with a load-sized diesel generator (650,000 ETB / 3.5 L/h minimum), payback, NPV, IRR, packages, and loan repayment vs monthly savings
- **Staff area** (Supabase login): leads, proposals with quote numbers, field audits, bank partners, appliance catalog, pricing with the live Commercial Bank of Ethiopia exchange rate

How every number is calculated: [calculation_methodology.md](calculation_methodology.md)

## Project layout
| Path | What |
|---|---|
| `src/utils/logic.js` | Sizing & finance engine (pure functions, tested in `logic.test.js`) |
| `src/components/` | Screens: `GuidedCalculator`, `PremiumResults`, `LoanCalculator`, `AdminPanel`, `SiteLocationPicker`, … |
| `api/` | Vercel server functions: `exchange-rate` (CBE), `solar-resource` (NASA POWER), `geocode` (OpenStreetMap) |
| `supabase/migrations/` | Database changes, run in name order in Supabase SQL Editor |
| `supabase/legacy/` | Original table scripts (see its README before running) |
| `server/solarman/` | Solarman sync code, server-only |
| `tests/` | Tests for the `api/` functions |

## Run locally
```bash
npm install
npm run dev     # http://localhost:5173 (api/ routes need `vercel dev`)
npm test        # engine + API tests
npm run build
```

## Configuration (Vercel → Settings → Environment Variables)
| Variable | Needed for |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Database and staff login |
| `ALLRATESTODAY_API_KEY` (optional) | Backup source for the CBE exchange rate |

Staff accounts: create users in Supabase Authentication, then set `app_metadata.role` to `admin` or `field` (see `supabase/migrations/20261207_secure_rls.sql`).

## Company website (crs-worldwide.com)

The static company site lives in `public/site/` and is generated from `site-src/build.py`
(edit the text there, then run `python3 site-src/build.py`). Styles and scripts are in
`public/site/site.css` and `public/site/site.js`; no WordPress or plugins.

Routing is in `vercel.json`:

| Address | Shows |
| --- | --- |
| crs-worldwide.com/ | Company home page |
| /solutions, /about (also /contact) | Company pages |
| /calculator | The backup power calculator |
| crs-backup-calculator.vercel.app/ | The calculator, as before |
| /home on any address | Company home page (handy for previews) |

The build publishes the calculator page as `dist/app.html` (see `vite.config.js`); set
`KEEP_INDEX_HTML=1` to keep `index.html` for `vite preview`.

The contact form saves a lead with `source = 'website'`, visible under Leads in the admin
portal. Run `supabase/migrations/20261211_lead_message.sql` once so the message text is
stored too.

## Staff access

- **Admin**: full access. A forgotten admin password gets a Supabase reset link by email.
- **Field officers** never receive codes themselves. When they need one, Supabase emails a one-time code to the admin's registered email; the officer asks the admin for it.
  - **First sign-in**: "Request field access" (name, email, password) sends the admin a code; the officer enters it under "Have an activation code?" to activate the account, then signs in with their own password. The admin can also approve or reject requests under **Staff** in the admin portal.
  - **Password change**: "Forgot password?" sends the admin a code; the officer enters it with a new password, then signs in with the new password.
  - Only the newest code works, each code works once and expires after 1 hour, 5 wrong tries lock it, and at most 3 codes an hour per officer. The Staff tab lists codes waiting to be used (not the codes themselves).

Setup (once):
1. Run `supabase/migrations/20261217_staff_access.sql` in the Supabase SQL Editor.
2. In Vercel → Settings → Environment Variables add `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Settings → API → service_role). Never put this key in the frontend or in git.
3. Supabase → Authentication → Emails → **Magic Link** template: include `{{ .Token }}` so the admin's email shows the code (suggested text in PR #10).
4. Supabase → Authentication → URL Configuration → Redirect URLs: add the site addresses (for the admin's reset link).

Supabase's built-in email sender allows only a few emails an hour. For heavier use, add your own SMTP under Authentication → Emails.
