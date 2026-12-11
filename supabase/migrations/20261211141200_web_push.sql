create table public.sq_push_devices (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique check (
    length(endpoint)<=2048 and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[^[:space:]#]+$'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  locale text not null default 'en' check (locale in ('en','ru')),
  timezone text not null default 'UTC' check (length(timezone) between 1 and 80),
  requests boolean not null default true,
  scheduled boolean not null default true,
  quiet_from time not null default '23:00',
  quiet_to time not null default '07:00',
  enabled_at timestamptz not null default now()
);
create index sq_push_devices_player_idx on public.sq_push_devices(player_id);
alter table public.sq_push_devices enable row level security;
create policy sq_push_device_owner on public.sq_push_devices for all to authenticated
using (player_id=(select auth.uid())) with check (player_id=(select auth.uid()));
revoke all on public.sq_push_devices from public,anon,authenticated;
grant select,delete on public.sq_push_devices to authenticated;
grant insert(endpoint,p256dh,auth,locale,timezone,requests,scheduled,quiet_from,quiet_to),
  update(endpoint,p256dh,auth,locale,timezone,requests,scheduled,quiet_from,quiet_to)
  on public.sq_push_devices to authenticated;

create table private.sq_push_jobs (
  device_id uuid references public.sq_push_devices on delete cascade,
  mission_id uuid references public.mission_instances on delete cascade,
  attempts int not null default 0,
  lease_until timestamptz not null default now(),
  settled boolean not null default false,
  primary key(device_id,mission_id)
);
create index sq_push_jobs_due on private.sq_push_jobs(lease_until) where not settled;

-- Derive eligibility again when claiming, so changes during quiet hours take effect.
create function private.sq_push_candidates(at_time timestamptz)
returns table(device_id uuid,mission_id uuid,kind text)
language sql stable set search_path='' as $$
  select d.id,m.id,case when m.state='incoming' then 'request' else 'scheduled' end
  from public.mission_instances m
  join public.mission_participants p on p.mission_id=m.id
  join public.crew_members cm on cm.crew_id=m.crew_id and cm.player_id=p.player_id
  join public.sq_push_devices d on d.player_id=p.player_id
  left join public.user_preferences user_pref on user_pref.player_id=d.player_id
  cross join lateral (select (
    at_time at time zone coalesce((select name from pg_catalog.pg_timezone_names where name=d.timezone),'UTC')
  )::time as clock) as local
  where m.notify and m.release_at<=at_time and m.release_at>greatest(at_time-interval '1 day',d.enabled_at)
    and (m.deadline_at is null or m.deadline_at>at_time)
    and (not m.private or m.owner_id=p.player_id)
    and (m.category='pet' or (user_pref.settings#>>'{settings,paused}') is distinct from 'true')
    and ((d.requests and m.state='incoming')
      or (d.scheduled and m.state='available'
        and not exists(select 1 from public.mission_completions c where c.mission_id=m.id and c.player_id=p.player_id)))
    and not case
      when d.quiet_from<d.quiet_to then local.clock>=d.quiet_from and local.clock<d.quiet_to
      when d.quiet_from>d.quiet_to then local.clock>=d.quiet_from or local.clock<d.quiet_to
      else false end
$$;

create function private.sq_claim_push(at_time timestamptz default now())
returns table(device_id uuid,mission_id uuid,kind text,endpoint text,p256dh text,auth text,locale text,attempts int)
language plpgsql security definer set search_path='' as $$
begin
  insert into private.sq_push_jobs(device_id,mission_id,lease_until)
  select c.device_id,c.mission_id,at_time from private.sq_push_candidates(at_time) c
  on conflict on constraint sq_push_jobs_pkey do nothing;

  return query
    with due as (
      select j.device_id,j.mission_id,c.kind from private.sq_push_jobs j
      join private.sq_push_candidates(at_time) c using(device_id,mission_id)
      where not j.settled and j.attempts<3 and j.lease_until<=at_time
      order by j.lease_until limit 40 for update of j skip locked
    ), claimed as (
      update private.sq_push_jobs j set attempts=j.attempts+1,lease_until=at_time+interval '2 minutes'
      from due
      where j.device_id=due.device_id and j.mission_id=due.mission_id
      returning j.device_id,j.mission_id,due.kind,j.attempts
    )
    select c.device_id,c.mission_id,c.kind,d.endpoint,d.p256dh,d.auth,d.locale,c.attempts
    from claimed c join public.sq_push_devices d on d.id=c.device_id;
end $$;

create function public.sq_claim_push()
returns table(device_id uuid,mission_id uuid,kind text,endpoint text,p256dh text,auth text,locale text,attempts int)
language sql security invoker set search_path='' as $$
  select * from private.sq_claim_push()
$$;

create function private.sq_finish_push(device uuid,mission uuid,attempt int,outcome text)
returns void language sql security definer set search_path='' as $$
  update private.sq_push_jobs j
  set settled=outcome<>'retry' or j.attempts>=3
  where j.device_id=device and j.mission_id=mission and j.attempts=attempt;

  delete from public.sq_push_devices d where d.id=device and outcome='gone'
    and exists(select 1 from private.sq_push_jobs j where j.device_id=device and j.mission_id=mission and j.attempts=attempt);
$$;

create function public.sq_finish_push(device uuid,mission uuid,attempt int,outcome text)
returns void language sql security invoker set search_path='' as $$
  select private.sq_finish_push(device,mission,attempt,outcome)
$$;

-- Vault is installed on Supabase. PL/pgSQL defers the lookup in the embedded test database.
create function private.sq_push_credentials()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  return (select decrypted_secret::jsonb from vault.decrypted_secrets where name='side_quest_web_push');
end $$;

create function private.sq_push_public_key()
returns text language sql stable security definer set search_path='' as $$
  select case when auth.uid() is not null then private.sq_push_credentials()->>'publicKey' end
$$;

create function public.sq_push_public_key()
returns text language sql stable security invoker set search_path='' as $$
  select private.sq_push_public_key()
$$;

create function public.sq_push_worker_credentials()
returns jsonb language sql stable security invoker set search_path='' as $$
  select private.sq_push_credentials()
$$;

revoke all on function private.sq_push_candidates(timestamptz),private.sq_claim_push(timestamptz),
  public.sq_claim_push(),private.sq_finish_push(uuid,uuid,int,text),public.sq_finish_push(uuid,uuid,int,text),
  private.sq_push_credentials(),public.sq_push_worker_credentials(),
  private.sq_push_public_key(),public.sq_push_public_key() from public,anon,authenticated;

grant execute on function private.sq_claim_push(timestamptz),public.sq_claim_push(),
  private.sq_finish_push(uuid,uuid,int,text),public.sq_finish_push(uuid,uuid,int,text),
  private.sq_push_credentials(),public.sq_push_worker_credentials() to service_role;
grant execute on function private.sq_push_public_key(),public.sq_push_public_key() to authenticated;

create function private.sq_run_push_worker()
returns bigint language plpgsql security invoker set search_path='' as $$
declare config jsonb := private.sq_push_credentials();
begin
  if config is null then return null; end if;
  return net.http_post(
    url := config->>'workerUrl',
    headers := jsonb_build_object('Content-Type','application/json','x-side-quest-worker',config->>'workerToken'),
    timeout_milliseconds := 10000
  );
end $$;
revoke all on function private.sq_run_push_worker() from public,anon,authenticated;

do $$
begin
  if exists(select 1 from pg_available_extensions where name='pg_net')
    and exists(select 1 from pg_extension where extname='pg_cron') then
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('side-quest-web-push','* * * * *','select private.sq_run_push_worker()');
  end if;
end $$;
