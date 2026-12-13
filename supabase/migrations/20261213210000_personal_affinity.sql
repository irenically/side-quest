alter table public.mission_instances add column affects_affinity boolean
  check (affects_affinity is null or (category='self' and (not private or not affects_affinity)));

create function private.sq_create_personal_with_affinity(draft jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare d record; mid uuid; actor uuid := auth.uid();
begin
  select * into d from jsonb_to_record(draft) as x(
    crew uuid, label text, details text, kind text, reward int, recipients uuid[],
    scope text, restricted boolean, lat double precision, lng double precision,
    location_label text, objectives text[], sequential boolean, notify boolean, save_location boolean,
    affects_affinity boolean, starts timestamptz, closes timestamptz, preferred timestamptz,
    start_day date, cadence text, weekdays int[], clock time, close_clock time, zone text);
  if actor is null or d.kind is distinct from 'self' or d.recipients is distinct from array[actor] then
    raise exception 'Personal affinity requires a self-assigned personal quest';
  end if;
  if d.cadence is null then
    mid := private.sq_create_mission(d.crew,d.label,d.details,'self',d.reward,d.recipients,
      d.scope,d.restricted,false,d.starts,d.closes,d.preferred,d.lat,d.lng,d.location_label,
      d.objectives,d.sequential,d.notify,d.save_location);
  else
    mid := private.sq_create_recurring(d.crew,d.label,d.details,'self',d.reward,d.recipients,
      d.scope,d.restricted,false,d.start_day,d.lat,d.lng,d.location_label,d.objectives,d.sequential,
      d.notify,d.save_location,null,d.cadence,d.weekdays,d.clock,d.close_clock,d.zone);
  end if;
  update public.mission_instances set affects_affinity=coalesce(d.affects_affinity,false) and not private
    where id=mid;
  return mid;
end $$;

create function public.sq_create_personal_with_affinity(draft jsonb)
returns uuid language sql security invoker set search_path='' as $$
  select private.sq_create_personal_with_affinity(draft)
$$;
revoke all on function private.sq_create_personal_with_affinity(jsonb),
  public.sq_create_personal_with_affinity(jsonb) from public,anon;
grant execute on function private.sq_create_personal_with_affinity(jsonb),
  public.sq_create_personal_with_affinity(jsonb) to authenticated;

-- Copy the seed's preference to generated occurrences and replacement seeds.
create function private.sq_inherit_personal_affinity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.template_id is not null and new.category='self' then
    select seed.affects_affinity into new.affects_affinity
      from public.mission_templates series
      join public.mission_instances seed on seed.id=(series.definition->>'seed')::uuid
      where series.id=new.template_id;
  end if;
  return new;
end $$;
revoke all on function private.sq_inherit_personal_affinity() from public;
create trigger sq_inherit_personal_affinity before insert or update of template_id on public.mission_instances
  for each row execute function private.sq_inherit_personal_affinity();

create or replace function private.sq_record_rapport() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  event_time timestamptz := clock_timestamp();
  people uuid[];
begin
  if new.private or new.state=old.state then return new; end if;
  if new.state in ('completed','cancelled','archived') then
    delete from public.sq_rapport_events where mission_id=new.id and kind='missed'
      and (at>event_time or new.state='completed');
  end if;
  if new.state not in ('active','declined','completed') then return new; end if;
  select array_agg(player_id) into people from public.mission_participants where mission_id=new.id;
  if old.state='incoming' and new.state in ('active','declined')
    and cardinality(people)=1 and actor=people[1] and actor<>new.owner_id then
    perform pg_advisory_xact_lock(hashtextextended(
      new.crew_id::text || least(actor,new.owner_id)::text || greatest(actor,new.owner_id)::text,0));
    if (new.state='declined' or new.deadline_at>event_time) and 2=(
      select count(*) from public.sq_rapport_consent
        where crew_id=new.crew_id and enabled
          and ((from_id=actor and toward_id=new.owner_id) or (from_id=new.owner_id and toward_id=actor))
    ) then
      insert into public.sq_rapport_events values (
        new.crew_id,new.id,new.owner_id,actor,
        case when new.state='declined' then 'declined' else 'missed' end,
        case when new.state='declined' then event_time else new.deadline_at end
      ) on conflict do nothing;
    end if;
  elsif new.state='completed' then
    insert into public.sq_rapport_events
    select new.crew_id,new.id,observer.player_id,completion.player_id,'completed',event_time
      from public.mission_completions completion
      join public.crew_members contributor
        on contributor.crew_id=new.crew_id and contributor.player_id=completion.player_id
      join public.crew_members observer on observer.crew_id=new.crew_id
      where completion.mission_id=new.id and observer.player_id<>completion.player_id
        and case
          when not (new.owner_id=any(people)) then observer.player_id=new.owner_id
          when cardinality(people)>1 then observer.player_id=any(people)
          else coalesce(new.affects_affinity, new.place='home' or new.category in ('relationship','crew'))
        end
      on conflict do nothing;
  end if;
  return new;
end $$;
