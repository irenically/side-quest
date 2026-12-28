begin;
alter table public.recipe_book_recipes
  add column source_author_profile_id uuid,
  add column author_avatar_id varchar(32),
  add column author_color varchar(7);
notify pgrst, 'reload schema';
commit;
