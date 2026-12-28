begin;

create table public.inventory_items (
  id uuid primary key,
  owner_id uuid references auth.users(id) on delete set null,
  crew_id uuid not null references public.crews(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  barcode text check (barcode is null or barcode ~ '^[0-9]{8,14}$'),
  quantity text not null default '1 шт.' check (char_length(quantity) <= 80),
  category text not null default 'other' check (category in (
    'vegetables', 'fruit', 'dairy', 'meat', 'fish', 'bakery', 'sauces',
    'preserves', 'pantry', 'drinks', 'ready', 'medicine', 'other'
  )),
  place text not null check (place in ('fridge', 'freezer', 'medicine')),
  date date,
  date_kind text not null default 'label' check (date_kind in ('label', 'estimate')),
  added_at timestamptz not null default now()
);
create index inventory_items_crew_date_idx on public.inventory_items (crew_id, date);

create table public.saved_barcodes (
  owner_id uuid not null references auth.users(id) on delete cascade,
  barcode text not null check (barcode ~ '^[0-9]{8,14}$'),
  name text not null check (char_length(trim(name)) between 1 and 200),
  primary key (owner_id, barcode)
);

alter table public.inventory_items enable row level security;
alter table public.saved_barcodes enable row level security;

revoke all on public.inventory_items, public.saved_barcodes from public, anon, authenticated;
grant select, delete on public.inventory_items to authenticated;
grant insert (id, owner_id, crew_id, name, barcode, quantity, category, place, date, date_kind, added_at)
  on public.inventory_items to authenticated;
grant update (name, barcode, quantity, category, place, date, date_kind)
  on public.inventory_items to authenticated;
grant select on public.saved_barcodes to authenticated;
grant insert (owner_id, barcode, name) on public.saved_barcodes to authenticated;
grant update on public.saved_barcodes to authenticated;

create policy crew_inventory_read on public.inventory_items for select to authenticated
  using (private.member(crew_id));
create policy crew_inventory_add on public.inventory_items for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.member(crew_id));
create policy crew_inventory_edit on public.inventory_items for update to authenticated
  using (private.member(crew_id)) with check (private.member(crew_id));
create policy crew_inventory_remove on public.inventory_items for delete to authenticated
  using (private.member(crew_id));

create policy own_barcode_read on public.saved_barcodes for select to authenticated
  using (owner_id = (select auth.uid()));
create policy own_barcode_add on public.saved_barcodes for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy own_barcode_edit on public.saved_barcodes for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

notify pgrst, 'reload schema';
commit;
