create table if not exists public.health_contact_requests (
 id uuid primary key, created_at timestamptz not null default now(),
 name text not null, email text not null, message text not null,
 contact_confirmed boolean not null check(contact_confirmed),
 consent_version text not null, notified_at timestamptz
);
alter table public.health_contact_requests enable row level security;
revoke all on public.health_contact_requests from public, anon, authenticated;
grant select, insert, update on public.health_contact_requests to service_role;
