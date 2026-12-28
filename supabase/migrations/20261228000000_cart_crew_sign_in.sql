begin;

create table private.sq_cart_households (
  crew_id uuid primary key references public.crews(id) on delete cascade,
  household_id uuid not null unique references cart_private.households(id) on delete cascade
);
revoke all on private.sq_cart_households from public, anon, authenticated;

-- Link the migrated crew only when both of its existing accounts match.
insert into private.sq_cart_households (crew_id, household_id)
select c.id, h.id
from public.crews c cross join cart_private.households h
where c.name = 'The Outlaws'
  and h.slug = 'the-order-of-the-empty-fridge'
  and 2 = (
    select count(*)
    from public.crew_members member
    join private.sq_accounts account on account.user_id = member.player_id
    where member.crew_id = c.id and account.nickname in ('formalumas', 'zhoraliutyj')
  );

create function private.sq_cart_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select link.household_id
  from private.sq_cart_households link
  join public.crew_members member on member.crew_id = link.crew_id
  where member.player_id = (select auth.uid())
$$;
revoke all on function private.sq_cart_household() from public, anon, authenticated;
grant execute on function private.sq_cart_household() to authenticated;

-- Preserve the existing Fellowship login and derive authenticated inserts
-- from crew membership. The caller cannot supply a household_id.
create function cart_private.shopping_item_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then cart_private.current_household()
    else private.sq_cart_household()
  end
$$;
revoke all on function cart_private.shopping_item_household() from public, anon, authenticated;
grant execute on function cart_private.shopping_item_household() to anon, authenticated;
alter table public.shopping_items alter column household_id
  set default cart_private.shopping_item_household();

grant select, delete on public.shopping_items to authenticated;
grant insert (name, quantity, unit) on public.shopping_items to authenticated;
grant update (name, quantity, unit, is_purchased) on public.shopping_items to authenticated;

create policy sq_cart_read on public.shopping_items for select to authenticated
  using (household_id = (select private.sq_cart_household()));
create policy sq_cart_add on public.shopping_items for insert to authenticated
  with check (household_id = (select private.sq_cart_household()));
create policy sq_cart_edit on public.shopping_items for update to authenticated
  using (household_id = (select private.sq_cart_household()))
  with check (household_id = (select private.sq_cart_household()));
create policy sq_cart_remove on public.shopping_items for delete to authenticated
  using (household_id = (select private.sq_cart_household()));

create function public.sq_cart_open() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', h.id, 'name', h.name)
  from cart_private.households h
  where h.id = private.sq_cart_household()
$$;
revoke all on function public.sq_cart_open() from public, anon, authenticated;
grant execute on function public.sq_cart_open() to authenticated;

notify pgrst, 'reload schema';
commit;
