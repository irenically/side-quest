-- The partial unique index ensures simultaneous saves update one crew-wide marker.
create function public.sq_save_home_base(crew uuid, lat double precision, lng double precision)
returns void language sql security invoker set search_path='' as $$
  insert into public.saved_locations(crew_id,name,latitude,longitude,home_base)
  values(crew,'Home Base',lat,lng,true)
  on conflict (crew_id) where home_base
  do update set latitude=excluded.latitude, longitude=excluded.longitude
$$;

revoke all on function public.sq_save_home_base(uuid,double precision,double precision) from public,anon;
grant execute on function public.sq_save_home_base(uuid,double precision,double precision) to authenticated;

alter publication supabase_realtime add table public.saved_locations;
