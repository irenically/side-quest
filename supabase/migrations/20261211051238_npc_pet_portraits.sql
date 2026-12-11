alter table public.pets
  add column npc_role text check (char_length(npc_role) between 1 and 60),
  add constraint sq_pet_portrait_path check (
    avatar_path is null or avatar_path ~ ('^' || crew_id::text || '/' || id::text || '/[0-9a-f-]{36}\.jpg$')
  ) not valid;

-- Removing a contact leaves the original mission and its rewards in the journal.
alter table public.mission_instances
  drop constraint mission_instances_crew_id_pet_id_fkey,
  add foreign key (crew_id,pet_id) references public.pets(crew_id,id) on delete set null (pet_id);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('side-quest-pet-portraits','side-quest-pet-portraits',false,1048576,array['image/jpeg']);

create policy sq_pet_portrait_read on storage.objects for select to authenticated using (
  bucket_id='side-quest-pet-portraits'
  and exists (select 1 from public.crews c where c.id::text=(storage.foldername(storage.objects.name))[1] and private.member(c.id))
);
create policy sq_pet_portrait_upload on storage.objects for insert to authenticated with check (
  bucket_id='side-quest-pet-portraits'
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
  and exists (select 1 from public.crews c where c.id::text=(storage.foldername(storage.objects.name))[1] and private.member(c.id))
);
create policy sq_pet_portrait_remove on storage.objects for delete to authenticated using (
  bucket_id='side-quest-pet-portraits'
  and exists (select 1 from public.crews c where c.id::text=(storage.foldername(storage.objects.name))[1] and private.member(c.id))
);
