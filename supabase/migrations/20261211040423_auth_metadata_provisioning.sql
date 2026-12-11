-- GoTrue can populate app metadata after creating the base auth.users row.
create or replace function private.sq_register_player() returns trigger
language plpgsql security definer set search_path='' as $$
declare nick text := new.raw_app_meta_data->>'side_quest_nickname';
begin
  if nick is null or exists(select 1 from private.sq_accounts where user_id=new.id) then
    return new;
  end if;
  if nick !~ '^[a-z0-9_а-яё]{3,24}$' then raise exception 'Invalid nickname'; end if;
  insert into private.sq_accounts values(nick,new.id);
  insert into public.profiles(id,nickname) values(new.id,nick);
  return new;
end $$;

create trigger sq_register_player_metadata after update of raw_app_meta_data on auth.users
for each row when (old.raw_app_meta_data is distinct from new.raw_app_meta_data)
execute function private.sq_register_player();

with provisioned as (
  insert into private.sq_accounts(nickname,user_id)
  select u.raw_app_meta_data->>'side_quest_nickname',u.id
  from auth.users u
  where u.email like '%@sidequest.example' and
    (u.raw_app_meta_data->>'side_quest_nickname') ~ '^[a-z0-9_а-яё]{3,24}$'
  on conflict do nothing
  returning nickname,user_id
)
insert into public.profiles(id,nickname)
select user_id,nickname from provisioned on conflict(id) do nothing;
