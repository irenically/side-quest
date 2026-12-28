begin;

create function public.recipe_book_save(p_crew_id uuid, p_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  recipe_id uuid;
  ingredient jsonb;
  step jsonb;
  item_position integer;
begin
  if jsonb_typeof(p_payload->'ingredients') <> 'array' or jsonb_array_length(p_payload->'ingredients') not between 1 and 100
    or jsonb_typeof(p_payload->'steps') <> 'array' or jsonb_array_length(p_payload->'steps') not between 1 and 100 then
    raise exception 'A recipe needs ingredients and steps';
  end if;

  if p_id is null then
    insert into public.recipe_book_recipes (
      crew_id, author_id, author_name, title, description, servings, preparation_minutes,
      tags, calories, protein_grams, fat_grams, carbohydrate_grams, fiber_grams, nutrition_source
    ) values (
      p_crew_id, auth.uid(),
      (select display_name from public.profiles where id = auth.uid()),
      p_payload->>'title', coalesce(p_payload->>'description', ''), (p_payload->>'servings')::integer,
      (p_payload->>'preparation_minutes')::integer,
      coalesce(array(select jsonb_array_elements_text(p_payload->'tags')), '{}'),
      (p_payload->>'calories')::numeric, (p_payload->>'protein_grams')::numeric,
      (p_payload->>'fat_grams')::numeric, (p_payload->>'carbohydrate_grams')::numeric,
      (p_payload->>'fiber_grams')::numeric, p_payload->>'nutrition_source'
    ) returning id into recipe_id;
  else
    update public.recipe_book_recipes set
      title = p_payload->>'title', description = coalesce(p_payload->>'description', ''),
      servings = (p_payload->>'servings')::integer,
      preparation_minutes = (p_payload->>'preparation_minutes')::integer,
      tags = coalesce(array(select jsonb_array_elements_text(p_payload->'tags')), '{}'),
      calories = (p_payload->>'calories')::numeric,
      protein_grams = (p_payload->>'protein_grams')::numeric,
      fat_grams = (p_payload->>'fat_grams')::numeric,
      carbohydrate_grams = (p_payload->>'carbohydrate_grams')::numeric,
      fiber_grams = (p_payload->>'fiber_grams')::numeric,
      nutrition_source = p_payload->>'nutrition_source'
    where id = p_id and crew_id = p_crew_id
    returning id into recipe_id;
    if recipe_id is null then raise exception 'Recipe not found or access denied'; end if;
    delete from public.recipe_book_ingredients where recipe_id = p_id and crew_id = p_crew_id;
    delete from public.recipe_book_steps where recipe_id = p_id and crew_id = p_crew_id;
  end if;

  item_position := 0;
  for ingredient in select value from jsonb_array_elements(p_payload->'ingredients') loop
    insert into public.recipe_book_ingredients(recipe_id, crew_id, position, name, quantity, unit)
      values (recipe_id, p_crew_id, item_position, ingredient->>'name', (ingredient->>'quantity')::numeric, ingredient->>'unit');
    item_position := item_position + 1;
  end loop;
  item_position := 0;
  for step in select value from jsonb_array_elements(p_payload->'steps') loop
    insert into public.recipe_book_steps(recipe_id, crew_id, position, instruction)
      values (recipe_id, p_crew_id, item_position, step->>'instruction');
    item_position := item_position + 1;
  end loop;
  return recipe_id;
end;
$$;

revoke all on function public.recipe_book_save(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.recipe_book_save(uuid, uuid, jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
