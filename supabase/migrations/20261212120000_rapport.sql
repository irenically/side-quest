-- A pair controls its optional penalties. Events are recorded alongside mission transitions.
create table public.sq_rapport_consent (
  crew_id uuid not null,
  from_id uuid not null,
  toward_id uuid not null,
  enabled boolean not null,
  primary key(crew_id,from_id,toward_id),
  foreign key(crew_id,from_id) references public.crew_members on delete cascade,
  foreign key(crew_id,toward_id) references public.crew_members on delete cascade,
  check(from_id <> toward_id)
);

create table public.sq_rapport_events (
  crew_id uuid not null,
  mission_id uuid not null references public.mission_instances on delete cascade,
  from_id uuid not null,
  toward_id uuid not null,
  kind text not null check(kind in ('completed','declined','missed')),
  at timestamptz not null,
  primary key(mission_id,from_id,toward_id,kind),
  foreign key(crew_id,from_id) references public.crew_members on delete cascade,
  foreign key(crew_id,toward_id) references public.crew_members on delete cascade,
  check(from_id <> toward_id)
);

create index sq_rapport_events_from_idx on public.sq_rapport_events(crew_id,from_id,at);
create index sq_rapport_events_toward_idx on public.sq_rapport_events(crew_id,toward_id,at);
alter table public.sq_rapport_consent enable row level security;
alter table public.sq_rapport_events enable row level security;
revoke all on public.sq_rapport_consent, public.sq_rapport_events from public, anon, authenticated;
grant select on public.sq_rapport_consent, public.sq_rapport_events to authenticated;
create policy sq_rapport_consent_pair on public.sq_rapport_consent for select to authenticated
  using (auth.uid() in (from_id,toward_id));
create policy sq_rapport_events_pair on public.sq_rapport_events for select to authenticated
  using (auth.uid() in (from_id,toward_id));

create function private.sq_set_rapport_consent(group_id uuid, partner uuid, opt_in boolean)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or actor=partner or not exists (
    select 1 from public.crew_members where crew_id=group_id and player_id=actor
  ) or not exists (
    select 1 from public.crew_members where crew_id=group_id and player_id=partner
  ) then raise exception 'Crew contact unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(
    group_id::text || least(actor,partner)::text || greatest(actor,partner)::text,0));
  insert into public.sq_rapport_consent values (group_id,actor,partner,opt_in)
    on conflict (crew_id,from_id,toward_id) do update set enabled=excluded.enabled;
  if not opt_in then
    delete from public.sq_rapport_events
      where crew_id=group_id and kind='missed' and at>clock_timestamp()
        and ((from_id=actor and toward_id=partner) or (from_id=partner and toward_id=actor));
  end if;
end $$;

create function public.sq_set_rapport_consent(group_id uuid, partner uuid, opt_in boolean)
returns void language sql security invoker set search_path='' as $$
  select private.sq_set_rapport_consent(group_id,partner,opt_in)
$$;
revoke all on function private.sq_set_rapport_consent(uuid,uuid,boolean),
  public.sq_set_rapport_consent(uuid,uuid,boolean) from public;
grant execute on function private.sq_set_rapport_consent(uuid,uuid,boolean),
  public.sq_set_rapport_consent(uuid,uuid,boolean) to authenticated;

create function private.sq_record_rapport() returns trigger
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
          else new.place='home' or new.category in ('relationship','crew')
        end
      on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.sq_record_rapport() from public;
create trigger sq_record_rapport after update of state on public.mission_instances
  for each row execute function private.sq_record_rapport();

alter publication supabase_realtime add table public.sq_rapport_consent;
