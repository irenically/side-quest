create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 48),
  avatar_path text
);
create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);
create table public.crew_members (
  crew_id uuid references public.crews on delete cascade,
  player_id uuid references public.profiles on delete cascade,
  primary key (crew_id, player_id)
);
create index crew_members_player_idx on public.crew_members(player_id,crew_id);
create table public.crew_invitations (
  token uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  created_by uuid not null references public.profiles on delete cascade,
  expires_at timestamptz not null default (now()+ interval '3 days'),
  redeemed_at timestamptz
);
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  species text not null,
  nickname text,
  description text,
  avatar_path text,
  unique (crew_id,id)
);
create table public.saved_locations (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  name text not null,
  latitude double precision not null check(latitude between -90 and 90),
  longitude double precision not null check(longitude between -180 and 180),
  home_base boolean not null default false,
  unique(crew_id,id)
);
create unique index one_crew_home on public.saved_locations(crew_id) where home_base;

create table public.mission_templates (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  owner_id uuid not null references public.profiles on delete cascade,
  private boolean not null default false,
  title text not null check(char_length(title) between 1 and 75),
  definition jsonb not null check(jsonb_typeof(definition)='object'),
  timezone text not null default 'UTC',
  next_release timestamptz,
  unique(crew_id,id)
);
create index mission_templates_release_idx on public.mission_templates(next_release) where next_release is not null;

create table public.mission_instances (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  owner_id uuid not null references public.profiles on delete cascade,
  template_id uuid,
  occurrence_key text,
  title text not null check(char_length(title) between 1 and 75),
  description text not null default '' check(char_length(description)<=1200),
  category text not null check(category in ('self','relationship','pet','crew','mystery')),
  xp integer not null check(xp between 1 and 500),
  private boolean not null default false,
  place text not null default 'anywhere' check(place in ('anywhere','home','map','favorite')),
  location_id uuid,
  pet_id uuid,
  latitude double precision check(latitude between -90 and 90),
  longitude double precision check(longitude between -180 and 180),
  release_at timestamptz not null default now(),
  preferred_at timestamptz,
  deadline_at timestamptz check(deadline_at > release_at),
  state text not null default 'available' check (state in ('available','incoming','active','completed','declined','cancelled','archived')),
  completion_rule text not null default 'shared' check(completion_rule in ('shared','all')),
  notify boolean not null default false,
  unique(template_id,occurrence_key),
  foreign key(crew_id,template_id) references public.mission_templates(crew_id,id) on delete cascade,
  foreign key(crew_id,location_id) references public.saved_locations(crew_id,id),
  foreign key(crew_id,pet_id) references public.pets(crew_id,id),
  check((place='map' and latitude is not null and longitude is not null and location_id is null)
     or (place='favorite' and location_id is not null and latitude is null and longitude is null)
     or (place in ('anywhere','home') and location_id is null and latitude is null and longitude is null))
);
create index mission_crew_release_idx on public.mission_instances(crew_id,release_at);
create index mission_notice_idx on public.mission_instances(release_at) where notify;
create table public.mission_participants (
  mission_id uuid references public.mission_instances on delete cascade,
  player_id uuid references public.profiles on delete cascade,
  primary key(mission_id,player_id)
);
create index mission_participants_player_idx on public.mission_participants(player_id,mission_id);
create table public.mission_objectives (
  mission_id uuid references public.mission_instances on delete cascade,
  ordinal integer not null check(ordinal>0),
  title text not null,
  completed_at timestamptz,
  primary key(mission_id,ordinal)
);
create table public.mission_completions (
  mission_id uuid references public.mission_instances on delete cascade,
  player_id uuid references public.profiles on delete cascade,
  completed_at timestamptz not null default now(),
  primary key(mission_id,player_id)
);
create table public.xp_transactions (
  mission_id uuid references public.mission_instances on delete cascade,
  player_id uuid references public.profiles on delete cascade,
  amount integer not null check(amount between 1 and 500),
  category text not null check(category in ('self','relationship','pet','crew','mystery')),
  earned_at timestamptz not null default now(),
  primary key(mission_id,player_id)
);
create index xp_player_idx on public.xp_transactions(player_id,earned_at);
create table public.notifications (
  mission_id uuid references public.mission_instances on delete cascade,
  player_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  primary key(mission_id,player_id)
);
create index notifications_player_idx on public.notifications(player_id,created_at);
create table public.user_preferences (
  player_id uuid primary key references public.profiles on delete cascade,
  settings jsonb not null default '{}' check(jsonb_typeof(settings)='object')
);

create function private.member(crew uuid) returns boolean
language sql security definer stable set search_path='' as $$
  select exists(select 1 from public.crew_members where crew_id=crew and player_id=(select auth.uid()))
$$;
create function private.can_see_mission(mid uuid) returns boolean
language sql security definer stable set search_path='' as $$
  select exists(select 1 from public.mission_instances m where m.id=mid
    and private.member(m.crew_id) and (not m.private or m.owner_id=(select auth.uid())))
$$;
create function private.shares_crew(profile uuid) returns boolean
language sql security definer stable set search_path='' as $$
  select exists(select 1 from public.crew_members cm join public.crew_members mine using(crew_id)
    where cm.player_id=profile and mine.player_id=(select auth.uid()))
$$;

alter table public.profiles enable row level security;
alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
alter table public.crew_invitations enable row level security;
alter table public.pets enable row level security;
alter table public.saved_locations enable row level security;
alter table public.mission_templates enable row level security;
alter table public.mission_instances enable row level security;
alter table public.mission_participants enable row level security;
alter table public.mission_objectives enable row level security;
alter table public.mission_completions enable row level security;
alter table public.xp_transactions enable row level security;
alter table public.notifications enable row level security;
alter table public.user_preferences enable row level security;

create policy profiles_read on public.profiles for select to authenticated using(id=(select auth.uid()) or private.shares_crew(id));
create policy own_profile on public.profiles for all to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy crews_read on public.crews for select to authenticated using(private.member(id));
create policy roster_read on public.crew_members for select to authenticated using(private.member(crew_id));
create policy crew_pets on public.pets for all to authenticated using(private.member(crew_id)) with check(private.member(crew_id));
create policy crew_locations on public.saved_locations for all to authenticated using(private.member(crew_id)) with check(private.member(crew_id));
create policy templates_read on public.mission_templates for select to authenticated using(private.member(crew_id) and (not private or owner_id=(select auth.uid())));
create policy missions_read on public.mission_instances for select to authenticated using(private.member(crew_id) and (not private or owner_id=(select auth.uid())));
create policy participants_read on public.mission_participants for select to authenticated using(private.can_see_mission(mission_id));
create policy objectives_read on public.mission_objectives for select to authenticated using(private.can_see_mission(mission_id));
create policy completions_read on public.mission_completions for select to authenticated using(private.can_see_mission(mission_id));
create policy xp_read on public.xp_transactions for select to authenticated using(player_id=(select auth.uid()) and private.can_see_mission(mission_id));
create policy own_notifications on public.notifications for select to authenticated using(player_id=(select auth.uid()) and private.can_see_mission(mission_id));
create policy own_preferences on public.user_preferences for all to authenticated using(player_id=(select auth.uid())) with check(player_id=(select auth.uid()));

revoke all on public.profiles,public.crews,public.crew_members,public.crew_invitations,public.pets,public.saved_locations,
  public.mission_templates,public.mission_instances,public.mission_participants,public.mission_objectives,public.mission_completions,
  public.xp_transactions,public.notifications,public.user_preferences from anon,authenticated;
grant select on public.profiles,public.crews,public.crew_members,public.pets,public.saved_locations,public.mission_templates,
  public.mission_instances,public.mission_participants,public.mission_objectives,public.mission_completions,public.xp_transactions,public.notifications,
  public.user_preferences to authenticated;
grant insert,update on public.profiles,public.user_preferences to authenticated;
grant insert,update,delete on public.pets,public.saved_locations to authenticated;

create function private.create_crew(label text) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); cid uuid;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  insert into public.crews(name) values (trim(label)) returning id into cid;
  insert into public.crew_members values(cid,actor);
  return cid;
end $$;
create function private.make_invite(crew uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare token_id uuid;
begin
  if not private.member(crew) then raise exception 'Crew membership required'; end if;
  insert into public.crew_invitations(crew_id,created_by) values(crew,auth.uid()) returning token into token_id;
  return token_id;
end $$;
create function private.join_crew(code uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); cid uuid;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  update public.crew_invitations set redeemed_at=now()
  where token=code and expires_at>now() and redeemed_at is null returning crew_id into cid;
  if cid is null then raise exception 'Invite is invalid or expired'; end if;
  insert into public.crew_members values(cid,actor) on conflict do nothing;
  return cid;
end $$;
create function private.create_mission(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text default 'anywhere', restricted boolean default false, require_all boolean default false,
  starts timestamptz default now(), closes timestamptz default null, preferred timestamptz default null,
  lat double precision default null, lng double precision default null, pet uuid default null, favorite uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); mid uuid; request boolean;
begin
  if not private.member(crew) then raise exception 'Crew membership required'; end if;
  if recipients is null or cardinality(recipients)=0 or exists (
    select 1 from unnest(recipients) p where not exists(select 1 from public.crew_members where crew_id=crew and player_id=p)
  ) then raise exception 'Recipients must belong to the crew'; end if;
  if restricted and exists(select 1 from unnest(recipients) p where p<>actor)
    then raise exception 'Private missions can only be self-assigned'; end if;
  request := not (actor=any(recipients));
  if request and cardinality(recipients)<>1 then raise exception 'Partner requests have one recipient'; end if;
  insert into public.mission_instances(crew_id,owner_id,title,description,category,xp,private,place,latitude,longitude,pet_id,location_id,
    release_at,deadline_at,preferred_at,state,completion_rule,notify)
  values(crew,actor,trim(label),details,kind,reward,restricted,scope,lat,lng,pet,favorite,starts,closes,preferred,
    case when request then 'incoming' else 'available' end,case when require_all then 'all' else 'shared' end,request)
  returning id into mid;
  insert into public.mission_participants select distinct mid,p from unnest(recipients) p;
  return mid;
end $$;
create function private.mission_action(mid uuid, verb text) returns text language plpgsql security definer set search_path='' as $$
declare m public.mission_instances%rowtype; actor uuid := auth.uid();
begin
  select * into m from public.mission_instances where id=mid for update;
  if not found or not private.can_see_mission(mid) then raise exception 'Mission unavailable'; end if;
  if verb='cancel' and m.owner_id=actor and m.state in ('available','incoming','active') then
    update public.mission_instances set state='cancelled' where id=mid;
    return 'cancelled';
  end if;
  if not exists(select 1 from public.mission_participants where mission_id=mid and player_id=actor)
     or m.release_at>clock_timestamp() or (m.deadline_at is not null and m.deadline_at<=clock_timestamp())
  then raise exception 'Mission unavailable'; end if;
  if verb='complete' and exists(select 1 from public.mission_completions where mission_id=mid and player_id=actor) then
    return m.state;
  end if;
  if verb in ('accept','decline') and m.state='incoming' then
    m.state := case when verb='accept' then 'active' else 'declined' end;
  elsif verb='complete' and m.state in ('available','active') and not exists(
    select 1 from public.mission_objectives where mission_id=mid and completed_at is null
  ) then
    insert into public.mission_completions(mission_id,player_id) values(mid,actor);
    if m.completion_rule='all' and exists(
      select 1 from public.mission_participants p where p.mission_id=mid and not exists (
        select 1 from public.mission_completions c where c.mission_id=mid and c.player_id=p.player_id)
    ) then
      m.state := 'active';
    else
      insert into public.xp_transactions(mission_id,player_id,amount,category)
      select mid,c.player_id,m.xp,m.category from public.mission_completions c where c.mission_id=mid
      on conflict do nothing;
      m.state := 'completed';
    end if;
  else raise exception 'Invalid mission transition';
  end if;
  update public.mission_instances set state=m.state where id=mid;
  return m.state;
end $$;

create function public.create_crew(label text) returns uuid language sql security invoker set search_path='' as $$
  select private.create_crew(label)
$$;
create function public.make_invite(crew uuid) returns uuid language sql security invoker set search_path='' as $$
  select private.make_invite(crew)
$$;
create function public.join_crew(code uuid) returns uuid language sql security invoker set search_path='' as $$
  select private.join_crew(code)
$$;
create function public.create_mission(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text default 'anywhere', restricted boolean default false, require_all boolean default false,
  starts timestamptz default now(), closes timestamptz default null, preferred timestamptz default null,
  lat double precision default null, lng double precision default null, pet uuid default null, favorite uuid default null
) returns uuid language sql security invoker set search_path='' as $$
  select private.create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,starts,closes,preferred,lat,lng,pet,favorite)
$$;
create function public.mission_action(mid uuid, verb text) returns text language sql security invoker set search_path='' as $$
  select private.mission_action(mid,verb)
$$;

revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
revoke execute on function public.create_crew(text),public.make_invite(uuid),public.join_crew(uuid),
  public.create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,uuid,uuid),
  public.mission_action(uuid,text) from public,anon;
grant execute on function public.create_crew(text),public.make_invite(uuid),public.join_crew(uuid),
  public.create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,uuid,uuid),
  public.mission_action(uuid,text) to authenticated;
alter publication supabase_realtime add table public.mission_instances,public.notifications,public.xp_transactions;

-- Called by a trusted scheduled job. The composite queue key makes retries safe.
create function private.enqueue_releases(cutoff timestamptz default now())
returns integer language plpgsql security invoker set search_path='' as $$
declare inserted integer;
begin
  insert into public.notifications(mission_id,player_id)
  select m.id,p.player_id
  from public.mission_instances m
  join public.mission_participants p on p.mission_id=m.id
  join public.crew_members cm on cm.crew_id=m.crew_id and cm.player_id=p.player_id
  where m.notify and m.release_at<=cutoff and (m.deadline_at is null or m.deadline_at>cutoff)
    and m.state in ('available','incoming')
    and (not m.private or m.owner_id=p.player_id)
  on conflict do nothing;
  get diagnostics inserted=row_count;
  return inserted;
end $$;
revoke execute on function private.enqueue_releases(timestamptz) from public,anon,authenticated;
