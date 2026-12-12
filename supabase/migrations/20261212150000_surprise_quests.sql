alter table public.mission_instances add column surprise_slot integer
  check (surprise_slot is null or (private and not notify and template_id is null));
create unique index sq_one_surprise_per_slot on public.mission_instances(crew_id,owner_id,surprise_slot)
  where surprise_slot is not null;

-- The slot and each player's stable seed determine timing and catalog rotation.
-- Only the scheduler can materialize a quest, and only during its current window.
create function private.sq_generate_surprises(as_of timestamptz default now())
returns integer language sql security invoker set search_path='' as $$
  with inputs as (
    select member.crew_id, member.player_id, zone.name as zone, seed.value,
      floor(((as_of at time zone zone.name)::date - date '1970-01-01') / 3.0)::int as slot
    from public.crew_members member
    join public.user_preferences pref using(player_id)
    join public.crews crew on crew.id=member.crew_id
    join pg_catalog.pg_timezone_names zone on zone.name=coalesce(
      (select name from pg_catalog.pg_timezone_names
        where name=pref.settings->>'surpriseTimezone'),
      (select name from pg_catalog.pg_timezone_names where name=crew.timezone),
      'UTC')
    cross join lateral (
      select sum(ascii(substr(member.player_id::text,i,1))*i)::int as value
      from generate_series(1,36) as i
    ) seed
    where pref.settings#>'{settings,random}'='true'::jsonb
      and (pref.settings#>'{settings,paused}') is distinct from 'true'::jsonb
  ), windows as (
    select *, ((date '1970-01-01' + slot*3 + mod(value+slot,2))
      + make_time(10 + mod(value+slot*7,10),0,0)) at time zone zone as opens
    from inputs
  ), catalog(idx,title,description,category) as (values
    (0,'Take the Scenic Route','On a walk or an errand, take a street you usually pass by.','self'),
    (1,'The Unplayed Track','Pick a song from a genre you rarely listen to and give it one full play.','self'),
    (2,'Small Act of Mischief','Leave your partner a playful note somewhere they’ll find it.','relationship'),
    (3,'Sidewalk Safari','Spot three things of the same color on your next walk.','self'),
    (4,'Unexpected Encore','Send your partner a song that reminds you of a good moment together.','relationship'),
    (5,'Kitchen Roulette','Pick an ingredient you already have and see what small snack you can make with it.','self'),
    (6,'Secret Compliment','Tell your partner one specific thing you appreciated recently.','relationship'),
    (7,'Offline Interlude','Pick ten minutes for yourself. Put the phone away and do whatever feels good.','self'),
    (8,'Postcard from Today','Notice a little detail that makes today feel different and write it down.','self'),
    (9,'Two-Person Soundtrack','Suggest a song each of you can add to a playlist for your next outing.','relationship'),
    (10,'Lucky Shelf','Open a book you already have at any page and read the first full paragraph you find.','self'),
    (11,'Kindness in the Wild','Do one small thing that would make your partner’s day easier.','relationship')
  ), inserted as (
    insert into public.mission_instances(crew_id,owner_id,surprise_slot,title,description,category,xp,
      private,place,state,release_at,deadline_at)
    select crew_id,player_id,slot,title,description,category,45,true,'anywhere','available',opens,opens+interval '24 hours'
    from windows join catalog on idx=mod(value+slot,12)
    where as_of>=opens and as_of<opens+interval '24 hours'
    on conflict (crew_id,owner_id,surprise_slot) where surprise_slot is not null do nothing
    returning id,owner_id
  ), assigned as (
    insert into public.mission_participants(mission_id,player_id)
    select id,owner_id from inserted returning mission_id
  )
  select count(*)::int from assigned
$$;
revoke all on function private.sq_generate_surprises(timestamptz) from public,anon,authenticated;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('side-quest-surprise-quests','* * * * *','select private.sq_generate_surprises()');
  end if;
end
$$;

create function private.sq_protect_surprise_offer() returns trigger
language plpgsql set search_path='' as $$
begin
  if to_jsonb(new)-'state' is distinct from to_jsonb(old)-'state' then
    raise exception 'Surprise quest details are fixed';
  end if;
  return new;
end $$;
revoke all on function private.sq_protect_surprise_offer() from public;
create trigger sq_protect_surprise_offer before update on public.mission_instances
  for each row when (old.surprise_slot is not null)
  execute function private.sq_protect_surprise_offer();
