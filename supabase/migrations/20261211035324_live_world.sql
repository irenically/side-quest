-- Side Quest identities share Supabase Auth with the project and live in their own namespace.
create table private.sq_accounts (
  nickname text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  check (char_length(nickname) between 3 and 24)
);

create function private.sq_register_player() returns trigger
language plpgsql security definer set search_path='' as $$
declare nick text := new.raw_app_meta_data->>'side_quest_nickname';
begin
  if nick is null then return new; end if;
  if nick !~ '^[a-z0-9_а-яё]{3,24}$' then raise exception 'Invalid nickname'; end if;
  insert into private.sq_accounts values(nick,new.id);
  insert into public.profiles(id,nickname) values(new.id,nick);
  return new;
end $$;
revoke all on function private.sq_register_player() from public,anon,authenticated;
create trigger sq_register_player after insert on auth.users
for each row execute function private.sq_register_player();

revoke insert,update on public.profiles from authenticated;
alter table public.crew_members add constraint sq_one_crew_per_player unique(player_id);

create function private.sq_lookup_login(nick text) returns text
language sql security definer stable set search_path='' as $$
  select u.email from private.sq_accounts a join auth.users u on u.id=a.user_id where a.nickname=nick
$$;
create function public.sq_lookup_login(nick text) returns text
language sql security invoker set search_path='' as $$ select private.sq_lookup_login(nick) $$;

create table private.sq_auth_limits (
  bucket text not null,
  window_at timestamptz not null,
  attempts integer not null default 1,
  primary key(bucket,window_at)
);
create function private.sq_allow_auth(actor text, signup boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare moment timestamptz := date_trunc(case when signup then 'hour' else 'minute' end,now());
        realm text := case when signup then 'signup' else 'login' end; hits integer;
begin
  delete from private.sq_auth_limits where window_at<now()-interval '2 hours';
  insert into private.sq_auth_limits(bucket,window_at)
    values(realm||':'||md5(actor),moment)
    on conflict (bucket,window_at) do update set attempts=sq_auth_limits.attempts+1
    where sq_auth_limits.attempts < case when signup then 8 else 35 end returning attempts into hits;
  if hits is null then return false; end if;
  if not signup then return true; end if;
  insert into private.sq_auth_limits(bucket,window_at) values('signup:global',moment)
    on conflict (bucket,window_at) do update set attempts=sq_auth_limits.attempts+1
    where sq_auth_limits.attempts<50 returning attempts into hits;
  return hits is not null;
end $$;
create function public.sq_allow_auth(actor text, signup boolean) returns boolean
language sql security invoker set search_path='' as $$ select private.sq_allow_auth(actor,signup) $$;

revoke all on function private.sq_lookup_login(text),private.sq_allow_auth(text,boolean),
  public.sq_lookup_login(text),public.sq_allow_auth(text,boolean) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.sq_lookup_login(text),private.sq_allow_auth(text,boolean),
  public.sq_lookup_login(text),public.sq_allow_auth(text,boolean) to service_role;

alter table public.mission_instances add column location_label text check (char_length(location_label)<=70);
alter table public.mission_instances add column sequential boolean not null default false;

create function private.sq_create_mission(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text, restricted boolean, require_all boolean, starts timestamptz, closes timestamptz, preferred timestamptz,
  lat double precision, lng double precision, location_label text, objectives text[], sequential boolean, notify boolean, save_location boolean
)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
  if cardinality(objectives)>20 or exists(select 1 from unnest(objectives) o where char_length(trim(o)) not between 1 and 200) then
    raise exception 'Invalid objectives';
  end if;
  mid := private.create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,
    coalesce(starts,now()),closes,preferred,lat,lng);
  update public.mission_instances m
    set location_label=sq_create_mission.location_label, sequential=sq_create_mission.sequential,
        notify=m.notify or sq_create_mission.notify
    where m.id=mid;
  insert into public.mission_objectives(mission_id,ordinal,title)
    select mid,i,trim(o) from unnest(objectives) with ordinality as v(o,i);
  if save_location and not restricted and scope='map' and location_label is not null then
    insert into public.saved_locations(crew_id,name,longitude,latitude) values(crew,location_label,lng,lat);
  end if;
  return mid;
end $$;

create function public.sq_create_mission(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text, restricted boolean, require_all boolean, starts timestamptz, closes timestamptz, preferred timestamptz,
  lat double precision, lng double precision, location_label text, objectives text[], sequential boolean, notify boolean, save_location boolean
) returns uuid language sql security invoker set search_path='' as $$
  select private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,starts,closes,preferred,
    lat,lng,location_label,objectives,sequential,notify,save_location)
$$;

create function private.sq_set_objective(mid uuid, item integer, checked boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); m public.mission_instances%rowtype;
begin
  select * into m from public.mission_instances where id=mid for update;
  if not found or not private.can_see_mission(mid)
    or not exists(select 1 from public.mission_participants where mission_id=mid and player_id=actor)
    or exists(select 1 from public.mission_completions where mission_id=mid and player_id=actor)
    or m.state not in ('active','available') or m.release_at>now() or m.deadline_at<=now()
  then raise exception 'Mission unavailable'; end if;
  if m.sequential and checked and exists(
    select 1 from public.mission_objectives where mission_id=mid and ordinal<item and completed_at is null
  ) then raise exception 'Complete prior objectives first'; end if;
  update public.mission_objectives set completed_at=case when checked then now() else null end
  where mission_id=mid and (ordinal=item or (m.sequential and not checked and ordinal>item));
end $$;
create function public.sq_set_objective(mid uuid,item integer,checked boolean) returns void
language sql security invoker set search_path='' as $$ select private.sq_set_objective(mid,item,checked) $$;

create function private.sq_archive(mid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.mission_instances m set state='archived' where m.id=mid and private.can_see_mission(mid)
  and (m.owner_id=auth.uid() or exists(select 1 from public.mission_participants p where p.mission_id=mid and p.player_id=auth.uid()))
  and (m.state in ('completed','declined','cancelled') or m.deadline_at<=now());
  if not found then raise exception 'Mission unavailable'; end if;
end $$;
create function public.sq_archive(mid uuid) returns void
language sql security invoker set search_path='' as $$ select private.sq_archive(mid) $$;

revoke all on function private.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean),
  public.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean),
  private.sq_set_objective(uuid,integer,boolean),public.sq_set_objective(uuid,integer,boolean),
  private.sq_archive(uuid),public.sq_archive(uuid) from public,anon;
grant execute on function private.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean),
  public.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean),
  private.sq_set_objective(uuid,integer,boolean),public.sq_set_objective(uuid,integer,boolean),
  private.sq_archive(uuid),public.sq_archive(uuid) to authenticated;

alter publication supabase_realtime add table public.mission_objectives,public.mission_completions,public.crew_members;
