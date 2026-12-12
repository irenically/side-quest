create table public.sq_mission_memories (
  mission_id uuid not null references public.mission_instances on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  note text not null default '' check (char_length(note)<=600),
  photo text check (octet_length(photo)<=180000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
  updated_at timestamptz not null default now(),
  primary key (mission_id,author_id),
  check (btrim(note)<>'' or photo is not null)
);
create index sq_mission_memories_recent_idx on public.sq_mission_memories(updated_at desc,mission_id,author_id);
alter table public.sq_mission_memories enable row level security;
revoke all on public.sq_mission_memories from public,anon,authenticated;
grant select,delete on public.sq_mission_memories to authenticated;
grant insert(mission_id,note,photo), update(note,photo) on public.sq_mission_memories to authenticated;

create function private.sq_can_write_memory(mid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select private.can_see_mission(mid) and exists (
    select 1 from public.mission_instances m
      join public.xp_transactions xp on xp.mission_id=m.id
      where m.id=mid and m.state in ('completed','archived')
        and xp.player_id=auth.uid() and xp.award_kind='completion'
  )
$$;
revoke all on function private.sq_can_write_memory(uuid) from public,anon;
grant execute on function private.sq_can_write_memory(uuid) to authenticated;

create policy sq_memories_read on public.sq_mission_memories for select to authenticated
  using (private.can_see_mission(mission_id));
create policy sq_memories_insert on public.sq_mission_memories for insert to authenticated
  with check (author_id=auth.uid() and private.sq_can_write_memory(mission_id));
create policy sq_memories_update on public.sq_mission_memories for update to authenticated
  using (author_id=auth.uid() and private.sq_can_write_memory(mission_id))
  with check (author_id=auth.uid() and private.sq_can_write_memory(mission_id));
create policy sq_memories_delete on public.sq_mission_memories for delete to authenticated
  using (author_id=auth.uid() and private.can_see_mission(mission_id));

create function private.sq_stamp_memory() returns trigger
language plpgsql set search_path='' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function private.sq_stamp_memory() from public;
create trigger sq_stamp_memory before update on public.sq_mission_memories
  for each row execute function private.sq_stamp_memory();
