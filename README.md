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

- **Admin**: full access. Forgot password emails the admin a Supabase reset link.
- **Field officers**: request an account from the sign-in window ("Request field access"); the admin approves or rejects it under **Staff** in the admin portal. A field officer who forgets their password asks for a reset; a 6-digit code goes to the admin's email (and shows in the Staff tab). The officer enters that code with a new password, then signs in with it. Codes work once, expire after 30 minutes and lock after 5 wrong tries.

Setup (once):
1. Run `supabase/migrations/20261217_staff_access.sql` in the Supabase SQL Editor.
2. In Vercel → Settings → Environment Variables add `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Settings → API → service_role). Never put this key in the frontend or in git.
3. To email codes to the admin, also add `SMTP_HOST`, `SMTP_PORT` (465), `SMTP_USER`, `SMTP_PASS` and optionally `SMTP_FROM`. Without them, codes still appear in the Staff tab.
4. Supabase → Authentication → URL Configuration → Redirect URLs: add the site addresses (for the admin's reset link).
