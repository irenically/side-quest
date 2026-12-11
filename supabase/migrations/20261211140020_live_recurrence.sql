-- Match Temporal's compatible disambiguation: shift spring gaps forward
-- and prefer the earlier instant during a repeated autumn hour.
create function private.sq_repeat_instant(wall timestamp, zone text)
returns timestamptz language sql stable set search_path='' as $$
  with candidates as (
    select wall at time zone zone as standard,
      (wall + ((((wall - interval '1 day') at time zone zone) at time zone 'UTC')
        - (wall - interval '1 day'))) at time zone 'UTC' as previous_offset
  )
  select case when previous_offset at time zone zone = wall then least(standard,previous_offset)
    else standard end from candidates
$$;

create function private.sq_repeat_next(
  earliest timestamptz, anchor date, cadence text, weekdays int[], clock time, zone text
) returns timestamptz language sql stable set search_path='' as $$
  select min(candidate)
  from generate_series(0,7) as d(offset_days)
  cross join lateral (select greatest(anchor,(earliest at time zone zone)::date)+offset_days as day) as local
  cross join lateral (select private.sq_repeat_instant(local.day+clock,zone) as candidate) as resolved
  where candidate>=earliest and (
    cadence='daily' or (cadence='weekly' and extract(isodow from local.day)=extract(isodow from anchor))
    or (cadence='custom' and extract(isodow from local.day)=any(weekdays))
  )
$$;

create function private.sq_repeat_end(
  opens timestamptz, next_open timestamptz, clock time, close_clock time, zone text
) returns timestamptz language sql stable set search_path='' as $$
  select case when close_clock is null or deadline<=opens then next_open else least(deadline,next_open) end
  from (
    select private.sq_repeat_instant(
      (opens at time zone zone)::date + case when close_clock<=clock then 1 else 0 end + close_clock,zone
    ) as deadline
  ) as closes
$$;

create function private.sq_create_recurring(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[], scope text,
  restricted boolean, require_all boolean, start_day date, lat double precision, lng double precision,
  location_label text, objectives text[], sequential boolean, notify boolean, save_location boolean, pet uuid,
  cadence text, weekdays int[], clock time, close_clock time, zone text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  anchor date;
  first_release timestamptz;
  next_open timestamptz;
  closes timestamptz;
  mid uuid;
  series uuid;
begin
  if cadence is null or cadence not in ('daily','weekly','custom') or clock is null or
    (cadence='custom' and (coalesce(cardinality(weekdays),0) not between 1 and 7
      or exists(select 1 from unnest(weekdays) as d where d is null or d not between 1 and 7))) or
    not exists(select 1 from pg_timezone_names where name=zone)
  then raise exception 'Invalid recurrence schedule'; end if;

  anchor := coalesce(start_day,(now() at time zone zone)::date);
  first_release := private.sq_repeat_next(now(),anchor,cadence,weekdays,clock,zone);
  next_open := private.sq_repeat_next(first_release+interval '1 microsecond',anchor,cadence,weekdays,clock,zone);
  closes := private.sq_repeat_end(first_release,next_open,clock,close_clock,zone);

  if pet is null then
    mid := private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,
      first_release,closes,null,lat,lng,location_label,objectives,sequential,notify,save_location);
  else
    mid := private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,
      first_release,closes,null,lat,lng,location_label,objectives,sequential,notify,save_location,pet);
  end if;
  insert into public.mission_templates(crew_id,owner_id,private,title,definition,timezone,next_release)
    values(crew,auth.uid(),restricted,trim(label),jsonb_build_object(
      'seed',mid,'cadence',cadence,'weekdays',coalesce(weekdays,'{}'),'anchor',anchor,'clock',clock,'close',close_clock
    ),zone,first_release) returning id into series;
  update public.mission_instances
    set template_id=series, occurrence_key=((first_release at time zone zone)::date)::text where id=mid;
  return mid;
end $$;

create function public.sq_create_recurring(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[], scope text,
  restricted boolean, require_all boolean, start_day date, lat double precision, lng double precision,
  location_label text, objectives text[], sequential boolean, notify boolean, save_location boolean, pet uuid,
  cadence text, weekdays int[], clock time, close_clock time, zone text
) returns uuid language sql security invoker set search_path='' as $$
  select private.sq_create_recurring(crew,label,details,kind,reward,recipients,scope,restricted,require_all,start_day,
    lat,lng,location_label,objectives,sequential,notify,save_location,pet,cadence,weekdays,clock,close_clock,zone)
$$;

-- The cursor points at the newest generated occurrence. When it releases,
-- generate the next one immediately so the journal always has an upcoming entry.
create function private.sq_generate_repeats(as_of timestamptz default now())
returns int language plpgsql security invoker set search_path='' as $$
declare
  series public.mission_templates%rowtype;
  seed public.mission_instances%rowtype;
  anchor date;
  cadence text;
  weekdays int[];
  clock time;
  close_clock time;
  opens timestamptz;
  next_open timestamptz;
  mid uuid;
  made int := 0;
begin
  for series in select * from public.mission_templates
    where next_release<=as_of and definition ? 'seed'
    order by next_release limit 100 for update skip locked
  loop
    select * into seed from public.mission_instances where id=(series.definition->>'seed')::uuid;
    if not found then
      update public.mission_templates set next_release=null where id=series.id;
      continue;
    end if;
    anchor := (series.definition->>'anchor')::date;
    cadence := series.definition->>'cadence';
    clock := (series.definition->>'clock')::time;
    close_clock := (series.definition->>'close')::time;
    weekdays := array(select jsonb_array_elements_text(series.definition->'weekdays')::int);
    opens := private.sq_repeat_next(series.next_release+interval '1 microsecond',anchor,
      cadence,weekdays,clock,series.timezone);
    for attempt in 1..32 loop
      next_open := private.sq_repeat_next(opens+interval '1 microsecond',anchor,
        cadence,weekdays,clock,series.timezone);
      insert into public.mission_instances(crew_id,owner_id,template_id,occurrence_key,title,description,
        category,xp,private,place,location_id,pet_id,latitude,longitude,release_at,deadline_at,state,
        completion_rule,notify,location_label,sequential)
      values(seed.crew_id,seed.owner_id,series.id,((opens at time zone series.timezone)::date)::text,
        seed.title,seed.description,seed.category,seed.xp,seed.private,seed.place,seed.location_id,
        seed.pet_id,seed.latitude,seed.longitude,opens,
        private.sq_repeat_end(opens,next_open,clock,close_clock,series.timezone),
        case when exists(select 1 from public.mission_participants
          where mission_id=seed.id and player_id=seed.owner_id) then 'available' else 'incoming' end,
        seed.completion_rule,seed.notify,seed.location_label,seed.sequential)
      on conflict (template_id,occurrence_key) do nothing returning id into mid;
      if mid is not null then
        insert into public.mission_participants(mission_id,player_id)
          select mid,player_id from public.mission_participants where mission_id=seed.id;
        insert into public.mission_objectives(mission_id,ordinal,title)
          select mid,ordinal,title from public.mission_objectives where mission_id=seed.id;
        made := made+1;
      end if;
      update public.mission_templates set next_release=opens where id=series.id;
      exit when opens>as_of;
      opens := next_open;
    end loop;
  end loop;
  return made;
end $$;

create function private.sq_stop_repeat(series uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.mission_templates t set next_release=null
    where t.id=series and t.owner_id=auth.uid() and private.member(t.crew_id) and t.definition ? 'seed';
  if not found then raise exception 'Schedule not available'; end if;
  update public.mission_instances set state='cancelled'
    where template_id=series and release_at>now() and state in ('available','incoming','active');
end $$;

create function public.sq_stop_repeat(series uuid)
returns void language sql security invoker set search_path='' as $$
  select private.sq_stop_repeat(series)
$$;

revoke all on function
  private.sq_repeat_instant(timestamp,text),
  private.sq_repeat_next(timestamptz,date,text,int[],time,text),
  private.sq_repeat_end(timestamptz,timestamptz,time,time,text),
  private.sq_generate_repeats(timestamptz),
  private.sq_stop_repeat(uuid), public.sq_stop_repeat(uuid),
  private.sq_create_recurring(uuid,text,text,text,integer,uuid[],text,boolean,boolean,date,double precision,double precision,text,text[],boolean,boolean,boolean,uuid,text,int[],time,time,text),
  public.sq_create_recurring(uuid,text,text,text,integer,uuid[],text,boolean,boolean,date,double precision,double precision,text,text[],boolean,boolean,boolean,uuid,text,int[],time,time,text)
  from public,anon,authenticated;

grant execute on function private.sq_stop_repeat(uuid), public.sq_stop_repeat(uuid),
  private.sq_create_recurring(uuid,text,text,text,integer,uuid[],text,boolean,boolean,date,double precision,double precision,text,text[],boolean,boolean,boolean,uuid,text,int[],time,time,text),
  public.sq_create_recurring(uuid,text,text,text,integer,uuid[],text,boolean,boolean,date,double precision,double precision,text,text[],boolean,boolean,boolean,uuid,text,int[],time,time,text)
  to authenticated;

alter publication supabase_realtime add table public.mission_templates;

-- The embedded database used by tests does not provide pg_cron.
do $$
begin
  if exists(select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('side-quest-recurring-missions','* * * * *','select private.sq_generate_repeats()');
  end if;
end $$;
