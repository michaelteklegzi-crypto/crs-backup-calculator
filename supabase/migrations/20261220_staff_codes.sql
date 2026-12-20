-- Staff codes are also shown to the admin in the portal's Staff tab, so they work even when the
-- code email doesn't arrive. Only the server (service key) can read this table.
alter table public.staff_otp_requests add column if not exists code text;
