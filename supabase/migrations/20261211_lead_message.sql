-- Messages sent from the website contact form (crs-worldwide.com/about#contact)
alter table public.leads add column if not exists message text;
