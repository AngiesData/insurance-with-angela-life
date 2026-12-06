create table if not exists public.resource_access_attempts (
  scope text primary key,
  window_start timestamptz not null default now(),
  attempts integer not null default 0
);
alter table public.resource_access_attempts enable row level security;
revoke all on public.resource_access_attempts from anon, authenticated;
create or replace function public.take_resource_attempt(p_scope text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_scope not in ('health','life') then return false; end if;
  insert into public.resource_access_attempts(scope,window_start,attempts)
  values(p_scope,now(),1)
  on conflict(scope) do update set
    attempts = case when resource_access_attempts.window_start < now()-interval '1 minute' then 1 else least(resource_access_attempts.attempts+1, 31) end,
    window_start = case when resource_access_attempts.window_start < now()-interval '1 minute' then now() else resource_access_attempts.window_start end
  returning attempts into n;
  return n <= 30;
end; $$;
revoke all on function public.take_resource_attempt(text) from public, anon, authenticated;
grant execute on function public.take_resource_attempt(text) to service_role;
