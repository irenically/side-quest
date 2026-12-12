create table public.sq_shared_locations (
  crew_id uuid not null,
  player_id uuid not null,
  longitude double precision not null check (longitude between -180 and 180),
  latitude double precision not null check (latitude between -90 and 90),
  shared_at timestamptz not null default clock_timestamp(),
  primary key (crew_id,player_id),
  foreign key (crew_id,player_id) references public.crew_members on delete cascade
);

create index sq_shared_locations_expiry on public.sq_shared_locations(shared_at);
alter table public.sq_shared_locations enable row level security;
revoke all on public.sq_shared_locations from public, anon, authenticated;
grant select on public.sq_shared_locations to authenticated;
create policy sq_current_locations_for_crew on public.sq_shared_locations
  for select to authenticated
  using (private.member(crew_id) and shared_at > statement_timestamp() - interval '24 hours');

create function private.sq_share_location(group_id uuid, lng double precision, lat double precision)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not private.member(group_id) then
    raise exception 'Crew membership required';
  end if;
  if lng is null and lat is null then
    delete from public.sq_shared_locations where crew_id=group_id and player_id=actor;
  else
    insert into public.sq_shared_locations(crew_id,player_id,longitude,latitude)
      values(group_id,actor,lng,lat)
    on conflict (crew_id,player_id) do update
      set longitude=excluded.longitude, latitude=excluded.latitude, shared_at=clock_timestamp();
  end if;
end $$;

create function public.sq_share_location(group_id uuid, lng double precision, lat double precision)
returns void language sql security invoker set search_path='' as $$
  select private.sq_share_location(group_id,lng,lat)
$$;
revoke all on function public.sq_share_location(uuid,double precision,double precision),
  private.sq_share_location(uuid,double precision,double precision) from public,anon;
grant execute on function public.sq_share_location(uuid,double precision,double precision),
  private.sq_share_location(uuid,double precision,double precision) to authenticated;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('side-quest-expire-shared-locations','* * * * *',
      'delete from public.sq_shared_locations where shared_at <= statement_timestamp() - interval ''24 hours''');
  end if;
end
$$;
