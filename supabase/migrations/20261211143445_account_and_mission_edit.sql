create table private.sq_recovery_codes (
  player_id uuid primary key references auth.users(id) on delete cascade,
  digest text not null check (digest ~ '^[0-9a-f]{64}$')
);
revoke all on private.sq_recovery_codes from public,anon,authenticated;

create function private.sq_store_recovery(player uuid, code_digest text)
returns void language sql security definer set search_path='' as $$
  insert into private.sq_recovery_codes(player_id,digest)
    select player,code_digest from private.sq_accounts where user_id=player
  on conflict(player_id) do update set digest=excluded.digest
$$;

create function private.sq_use_recovery(login_nick text, code_digest text)
returns uuid language sql security definer set search_path='' as $$
  delete from private.sq_recovery_codes r using private.sq_accounts a
  where r.player_id=a.user_id and a.nickname=login_nick and r.digest=code_digest
  returning r.player_id
$$;

create function public.sq_store_recovery(player uuid, code_digest text)
returns void language sql security invoker set search_path='' as $$
  select private.sq_store_recovery(player,code_digest)
$$;

create function public.sq_use_recovery(login_nick text, code_digest text)
returns uuid language sql security invoker set search_path='' as $$
  select private.sq_use_recovery(login_nick,code_digest)
$$;

create function private.sq_leave_crew_as(player uuid)
returns void language plpgsql security definer set search_path='' as $$
declare group_id uuid; successor uuid;
begin
  select crew_id into group_id from public.crew_members where player_id=player;
  if not found then return; end if;
  perform 1 from public.crews where id=group_id for update;
  delete from public.crew_members where crew_id=group_id and player_id=player;
  if not found then return; end if;
  select player_id into successor from public.crew_members where crew_id=group_id order by player_id limit 1;
  if successor is null then
    delete from public.crews where id=group_id;
    return;
  end if;

  update public.mission_templates set next_release=null
    where crew_id=group_id and owner_id=player;
  delete from public.crew_invitations where crew_id=group_id and created_by=player;

  update public.mission_instances m set state='cancelled'
    where m.crew_id=group_id and m.state in ('available','incoming','active')
      and (m.owner_id=player and (m.private or m.release_at>now())
        or exists(select 1 from public.mission_participants p where p.mission_id=m.id and p.player_id=player)
          and not exists(select 1 from public.mission_participants p where p.mission_id=m.id and p.player_id<>player));
  delete from public.mission_participants p using public.mission_instances m
    where m.id=p.mission_id and m.crew_id=group_id and p.player_id=player
      and m.state in ('available','incoming','active');
  update public.mission_instances m
    set owner_id=coalesce((select p.player_id from public.mission_participants p
      join public.crew_members cm on cm.player_id=p.player_id and cm.crew_id=group_id
      where p.mission_id=m.id order by p.player_id limit 1),successor),
      state=case when m.state='incoming' then 'available' else m.state end
    where m.crew_id=group_id and m.owner_id=player and not m.private;
  update public.mission_templates set owner_id=successor
    where crew_id=group_id and owner_id=player and not private;
end $$;

create function private.sq_leave_crew()
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform private.sq_leave_crew_as(auth.uid());
end $$;

create function public.sq_leave_crew()
returns void language sql security invoker set search_path='' as $$
  select private.sq_leave_crew()
$$;

create function private.sq_prepare_account_deletion(player uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from private.sq_accounts where user_id=player) then
    raise exception 'Side Quest account required';
  end if;
  -- Portraits are crew assets. Detach Storage ownership without changing their paths or access policies.
  update storage.objects set owner=null,owner_id=null
    where bucket_id='side-quest-pet-portraits' and (owner_id=player::text or owner=player);
end $$;

create function public.sq_prepare_account_deletion(player uuid)
returns void language sql security invoker set search_path='' as $$
  select private.sq_prepare_account_deletion(player)
$$;

-- Preserve crew history in the same transaction as the Auth account deletion.
create function private.sq_before_account_deletion()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from private.sq_accounts where user_id=old.id) then
    perform private.sq_leave_crew_as(old.id);
  end if;
  return old;
end $$;

revoke all on function private.sq_before_account_deletion() from public,anon,authenticated;
create trigger sq_before_account_deletion before delete on auth.users
  for each row execute function private.sq_before_account_deletion();

revoke all on function private.sq_store_recovery(uuid,text),private.sq_use_recovery(text,text),
  public.sq_store_recovery(uuid,text),public.sq_use_recovery(text,text),
  private.sq_leave_crew_as(uuid),private.sq_leave_crew(),public.sq_leave_crew(),
  private.sq_prepare_account_deletion(uuid),public.sq_prepare_account_deletion(uuid)
from public,anon,authenticated;

grant execute on function private.sq_store_recovery(uuid,text),private.sq_use_recovery(text,text),
  public.sq_store_recovery(uuid,text),public.sq_use_recovery(text,text),
  private.sq_prepare_account_deletion(uuid),public.sq_prepare_account_deletion(uuid) to service_role;
grant execute on function private.sq_leave_crew(),public.sq_leave_crew() to authenticated;

create function private.sq_edit_mission(mid uuid, changes jsonb, scope_series boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  m public.mission_instances%rowtype;
  series public.mission_templates%rowtype;
  draft_series public.mission_templates%rowtype;
  recipients uuid[];
  steps text[];
  new_id uuid;
  start_day date;
  new_zone text;
begin
  if scope_series then
    select * into series from public.mission_templates where id=mid for update;
    if not found or series.owner_id is distinct from auth.uid() or not private.member(series.crew_id)
      or series.next_release is null then raise exception 'Schedule cannot be edited'; end if;
    select * into strict m from public.mission_instances where id=(series.definition->>'seed')::uuid;
  else
    select * into m from public.mission_instances where id=mid for update;
    if not found or m.owner_id is distinct from auth.uid() or not private.member(m.crew_id)
      or m.template_id is not null or m.state not in ('available','incoming')
      or m.deadline_at<=now()
      or exists(select 1 from public.mission_completions where mission_id=mid)
      or exists(select 1 from public.mission_objectives where mission_id=mid and completed_at is not null)
    then raise exception 'Mission cannot be edited'; end if;
  end if;

  steps := array(select jsonb_array_elements_text(changes->'objectives'));
  if cardinality(steps)>20 or exists(select 1 from unnest(steps) s where char_length(btrim(s)) not between 1 and 200)
    then raise exception 'Invalid objectives'; end if;
  if not scope_series then
    update public.mission_instances set
      title=btrim(changes->>'title'),
      description=coalesce(changes->>'description',''),
      xp=(changes->>'xp')::int,
      release_at=coalesce((changes->>'release')::timestamptz,m.release_at),
      preferred_at=(changes->>'preferred')::timestamptz,
      deadline_at=(changes->>'deadline')::timestamptz
    where id=mid;
    delete from public.mission_objectives where mission_id=mid;
    insert into public.mission_objectives(mission_id,ordinal,title)
      select mid,i,btrim(s) from unnest(steps) with ordinality as v(s,i);
    return mid;
  end if;

  select array_agg(p.player_id) into recipients from public.mission_participants p
    join public.crew_members cm on cm.player_id=p.player_id and cm.crew_id=m.crew_id
    where p.mission_id=m.id;
  new_zone := changes->>'timezone';
  -- If the current occurrence belongs to a local day already in play, start the edited series on a later day.
  select greatest((changes->>'startDay')::date,max((release_at at time zone new_zone)::date)+1)
    into start_day
    from public.mission_instances
    where template_id=series.id and release_at<=now() and state not in ('cancelled','declined');

  if changes->>'cadence'='weekly' and changes->>'startDay' is not null then
    start_day := start_day + ((extract(isodow from (changes->>'startDay')::date)::int
      - extract(isodow from start_day)::int + 7) % 7);
  end if;

  new_id := private.sq_create_recurring(m.crew_id,changes->>'title',coalesce(changes->>'description',''),
    m.category,(changes->>'xp')::int,recipients,m.place,m.private,m.completion_rule='all',start_day,
    m.latitude,m.longitude,m.location_label,steps,m.sequential,m.notify,false,m.pet_id,
    changes->>'cadence',array(select jsonb_array_elements_text(changes->'weekdays')::int),
    (changes->>'clock')::time,(changes->>'close')::time,new_zone);
  select t.* into strict draft_series from public.mission_templates t
    join public.mission_instances i on i.template_id=t.id where i.id=new_id;

  -- Replace only future entries. History and earned XP keep their original instance IDs and values.
  delete from public.mission_instances where template_id=series.id and release_at>now()
    and state in ('available','incoming','active','cancelled');
  update public.mission_instances set template_id=series.id where id=new_id;
  update public.mission_templates set title=draft_series.title,definition=draft_series.definition,
    timezone=draft_series.timezone,next_release=draft_series.next_release where id=series.id;
  delete from public.mission_templates where id=draft_series.id;
  return new_id;
end $$;

create function public.sq_edit_mission(mid uuid, changes jsonb, scope_series boolean)
returns uuid language sql security invoker set search_path='' as $$
  select private.sq_edit_mission(mid,changes,scope_series)
$$;

revoke all on function private.sq_edit_mission(uuid,jsonb,boolean),public.sq_edit_mission(uuid,jsonb,boolean)
from public,anon,authenticated;
grant execute on function private.sq_edit_mission(uuid,jsonb,boolean),public.sq_edit_mission(uuid,jsonb,boolean)
to authenticated;
