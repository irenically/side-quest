-- Preserve the existing RPC signature for clients without a selected pet.
create function private.sq_create_mission(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text, restricted boolean, require_all boolean, starts timestamptz, closes timestamptz, preferred timestamptz,
  lat double precision, lng double precision, location_label text, objectives text[], sequential boolean,
  notify boolean, save_location boolean, pet uuid
)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid;
begin
  if not private.member(crew) or kind <> 'pet' or not exists(
    select 1 from public.pets p where p.crew_id=crew and p.id=pet
  ) then
    raise exception 'Pet not available for this mission';
  end if;

  mid := private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,
    starts,closes,preferred,lat,lng,location_label,objectives,sequential,notify,save_location);
  update public.mission_instances set pet_id=pet where id=mid;
  return mid;
end $$;

create function public.sq_create_mission(
  crew uuid, label text, details text, kind text, reward integer, recipients uuid[],
  scope text, restricted boolean, require_all boolean, starts timestamptz, closes timestamptz, preferred timestamptz,
  lat double precision, lng double precision, location_label text, objectives text[], sequential boolean,
  notify boolean, save_location boolean, pet uuid
)
returns uuid language sql security invoker set search_path='' as $$
  select private.sq_create_mission(crew,label,details,kind,reward,recipients,scope,restricted,require_all,
    starts,closes,preferred,lat,lng,location_label,objectives,sequential,notify,save_location,pet)
$$;

revoke all on function
  private.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,uuid),
  public.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,uuid)
  from public,anon;
grant execute on function
  private.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,uuid),
  public.sq_create_mission(uuid,text,text,text,integer,uuid[],text,boolean,boolean,timestamptz,timestamptz,timestamptz,double precision,double precision,text,text[],boolean,boolean,boolean,uuid)
  to authenticated;

alter publication supabase_realtime add table public.pets;
