import { createClient } from '@supabase/supabase-js';

// Values come from Vercel environment variables. The fallbacks are the project's PUBLIC anon key
// (safe to ship: access is controlled by row-level security), so builds work without env vars.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://sgujhtscljahoagparmc.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNndWpodHNjbGphaG9hZ3Bhcm1jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxMTg4NTIsImV4cCI6MjA5MjY5NDg1Mn0.H_uFMPX_ZYpeLkZ0CF2ZUKQL5yXVG7QmCtNCuYqaLMA';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Database Schema Instructions for Admin:
/*
Table 1: 'leads'
- id: uuid (primary key)
- created_at: timestamp
- name: text
- phone: text (unique)
- email: text
- location: text
- source: text (residential/sme)

Table 2: 'proposals'
- id: uuid (primary key)
- lead_id: uuid (foreign key -> leads.id)
- created_at: timestamp
- system_size_pv_kw: numeric
- system_size_battery_kwh: numeric
- system_size_inverter_kw: numeric
- total_capex: numeric
- analysis_json: jsonb (stores full calculation results)

Table 3: 'site_visits'
- id: uuid (primary key)
- lead_id: uuid (foreign key -> leads.id)
- created_at: timestamp
- preferred_date: date
- preferred_time: text
- address: text
- notes: text
- status: text (pending/scheduled/completed)

Table 4: 'loan_applications'
- id: uuid (primary key)
- lead_id: uuid (foreign key -> leads.id)
- created_at: timestamp
- loan_amount: numeric
- down_payment: numeric
- term_years: integer
- monthly_payment: numeric
- status: text (submitted/reviewing/approved/rejected)
*/
