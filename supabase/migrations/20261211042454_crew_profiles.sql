alter table public.profiles
  add column display_name text,
  add constraint sq_display_name check (
    display_name is null or (display_name=btrim(display_name) and char_length(display_name) between 1 and 32
      and display_name !~ '[[:cntrl:]]')
  ),
  add constraint sq_avatar_path check (
    avatar_path is null or avatar_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.jpg$')
  );

grant update(display_name,avatar_path) on public.profiles to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('side-quest-avatars','side-quest-avatars',false,1048576,array['image/jpeg']);

create policy sq_avatar_read on storage.objects for select to authenticated using (
  bucket_id='side-quest-avatars' and (
    (storage.foldername(name))[1]=(select auth.uid())::text
    or exists (
      select 1 from public.profiles p where p.id::text=(storage.foldername(name))[1]
        and private.shares_crew(p.id)
    )
  )
);
create policy sq_avatar_upload on storage.objects for insert to authenticated with check (
  bucket_id='side-quest-avatars'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$')
);
create policy sq_avatar_remove on storage.objects for delete to authenticated using (
  bucket_id='side-quest-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text
);

alter publication supabase_realtime add table public.profiles;
