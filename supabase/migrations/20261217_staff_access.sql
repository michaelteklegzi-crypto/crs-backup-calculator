-- Staff access requests and the admin one-time codes (OTP) that approve them.
-- Only the server (service role key, /api/staff) reads or writes these tables:
-- row-level security is on and no policies are granted to anon or signed-in users.
-- The codes themselves are generated and checked by Supabase Auth; nothing secret is stored here.

create table if not exists public.staff_requests (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users (id) on delete set null,
    email text not null,
    full_name text,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    created_at timestamptz not null default now(),
    decided_at timestamptz,
    decided_by uuid
);
create index if not exists staff_requests_status_idx on public.staff_requests (status, created_at desc);

-- One row per code emailed to the admin: who it is for and why ('activate' or 'reset').
create table if not exists public.staff_otp_requests (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    email text not null,
    kind text not null check (kind in ('activate', 'reset')),
    attempts int not null default 0,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used_at timestamptz,
    outcome text
);
create index if not exists staff_otp_requests_created_idx on public.staff_otp_requests (created_at desc);

alter table public.staff_requests enable row level security;
alter table public.staff_otp_requests enable row level security;
revoke all on public.staff_requests from anon, authenticated;
revoke all on public.staff_otp_requests from anon, authenticated;

-- Replaces an earlier draft of this migration, if it was run.
drop table if exists public.password_reset_codes;
