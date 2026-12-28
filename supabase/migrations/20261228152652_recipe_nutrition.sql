begin;
alter table public.recipe_book_recipes add constraint recipe_book_nutrition_complete check (
  (nutrition_source is null and calories is null and protein_grams is null and fat_grams is null
    and carbohydrate_grams is null and fiber_grams is null)
  or (nutrition_source is not null and calories is not null and protein_grams is not null
    and fat_grams is not null and carbohydrate_grams is not null and fiber_grams is not null)
);
notify pgrst, 'reload schema';
commit;
