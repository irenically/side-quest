alter table public.mission_instances add column organizer_id uuid references public.profiles on delete set null,
  add column organized_at timestamptz;
alter table public.xp_transactions add column award_kind text not null default 'completion'
  check(award_kind in ('completion','organization'));
alter table public.xp_transactions drop constraint xp_transactions_pkey,
  add primary key(mission_id,player_id,award_kind);

create function private.sq_create_organized(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text, starts timestamptz, closes timestamptz, preferred timestamptz,
  lat double precision, lng double precision, location_label text, objectives text[],
  sequential boolean, notify boolean, surprise boolean, save_location boolean, pet uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid; actor uuid := auth.uid();
begin
  if cardinality(array(select distinct person from unnest(recipients) as person))<2
    or actor is null or not coalesce(actor=any(recipients),false) then
    raise exception 'Co-op participants are required';
  end if;
  if pet is null then
    mid := private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,false,true,
      starts,closes,preferred,lat,lng,location_label,objectives,sequential,notify,(save_location and not surprise));
  else
    mid := private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,false,true,
      starts,closes,preferred,lat,lng,location_label,objectives,sequential,notify,(save_location and not surprise),pet);
  end if;
  update public.mission_instances set organizer_id=actor, private=surprise where id=mid;
  return mid;
end $$;

create function public.sq_create_organized(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text, starts timestamptz, closes timestamptz, preferred timestamptz,
  lat double precision, lng double precision, location_label text, objectives text[],
  sequential boolean, notify boolean, surprise boolean, save_location boolean, pet uuid
) returns uuid language sql security invoker set search_path='' as $$
  select private.sq_create_organized(crew,label,details,kind,reward,recipients,scope,starts,closes,preferred,
    lat,lng,location_label,objectives,sequential,notify,surprise,save_location,pet)
$$;

create function private.sq_organizer_action(mid uuid, verb text)
returns void language plpgsql security definer set search_path='' as $$
declare m public.mission_instances%rowtype; actor uuid := auth.uid();
begin
  select * into m from public.mission_instances where id=mid for update;
  if not found or actor is null or actor is distinct from m.organizer_id
    or not private.member(m.crew_id) then raise exception 'Organizer action unavailable'; end if;
  if verb='organize' and m.organized_at is not null then return; end if;
  if m.state<>'completed' and m.deadline_at<=clock_timestamp() then
    raise exception 'Organizer action unavailable';
  end if;
  if verb='organize' and m.state in ('available','active','completed') then
    update public.mission_instances set organized_at=clock_timestamp() where id=mid;
    insert into public.xp_transactions(mission_id,player_id,amount,category,award_kind)
      values(mid,actor,50,'relationship','organization') on conflict do nothing;
  elsif verb='reveal' and m.state='available' then
    update public.mission_instances set private=false where id=mid and private;
  else raise exception 'Invalid organizer action';
  end if;
end $$;

create function public.sq_organizer_action(mid uuid, verb text)
returns void language sql security invoker set search_path='' as $$
  select private.sq_organizer_action(mid,verb)
$$;

revoke all on function private.sq_create_organized(uuid,text,text,text,integer,uuid[],text,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,boolean,uuid),
  public.sq_create_organized(uuid,text,text,text,integer,uuid[],text,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,boolean,uuid),
  private.sq_organizer_action(uuid,text), public.sq_organizer_action(uuid,text) from public,anon;
grant execute on function private.sq_create_organized(uuid,text,text,text,integer,uuid[],text,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,boolean,uuid),
  public.sq_create_organized(uuid,text,text,text,integer,uuid[],text,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,boolean,uuid),
  private.sq_organizer_action(uuid,text), public.sq_organizer_action(uuid,text) to authenticated;


create function private.sq_guard_surprise_completion() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.mission_instances
    where id=new.mission_id and private and organizer_id is not null) then
    raise exception 'Reveal the quest before completing it';
  end if;
  return new;
end $$;
revoke all on function private.sq_guard_surprise_completion() from public;
create trigger sq_guard_surprise_completion before insert on public.mission_completions
  for each row execute function private.sq_guard_surprise_completion();
