create table if not exists public.life_quote_requests (
 id uuid primary key, created_at timestamptz not null default now(),
 first_name text not null, last_name text not null, email text not null,
 state text not null check(state='MA'), product text not null, goal text not null,
 accidental_preference text, consent_version text not null,
 accuracy_confirmed boolean not null check(accuracy_confirmed),
 contact_confirmed boolean not null check(contact_confirmed),
 notified_at timestamptz
);
alter table public.life_quote_requests enable row level security;
revoke all on public.life_quote_requests from anon, authenticated;
grant select, insert, update on public.life_quote_requests to service_role;
create table if not exists public.quote_rate_limit (
 id integer primary key check(id=1), window_start timestamptz not null, attempts integer not null
);
alter table public.quote_rate_limit enable row level security;
revoke all on public.quote_rate_limit from anon, authenticated;
create or replace function public.take_quote_attempt() returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into public.quote_rate_limit values(1,now(),1)
 on conflict(id) do update set attempts=case when quote_rate_limit.window_start < now()-interval '1 minute' then 1 else least(quote_rate_limit.attempts+1,11) end,
 window_start=case when quote_rate_limit.window_start < now()-interval '1 minute' then now() else quote_rate_limit.window_start end
 returning attempts into n;
 return n<=10;
end; $$;
revoke all on function public.take_quote_attempt() from public, anon, authenticated;
grant execute on function public.take_quote_attempt() to service_role;