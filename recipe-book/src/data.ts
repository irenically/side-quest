import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://example.invalid',
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'demo-only',
  { auth: { storageKey: 'side-quest-auth-v1', detectSessionInUrl: false } },
)

export type Ingredient = { id?: number; position: number; name: string; quantity: number; unit: string }
export type Step = { id?: number; position: number; instruction: string }
export type Recipe = {
  id: string; crew_id: string; author_id: string | null; author_name: string | null
  author_avatar_id: string | null; author_color: string | null
  title: string; description: string; servings: number; preparation_minutes: number | null
  photo_path: string | null; calories: number | null; protein_grams: number | null
  fat_grams: number | null; carbohydrate_grams: number | null; fiber_grams: number | null
  nutrition_source: string | null; tags: string[]; created_at: string
  ingredients: Ingredient[]; steps: Step[]; photo_url?: string
}
export type RecipeDraft = Pick<Recipe, 'title' | 'description' | 'servings' | 'preparation_minutes' | 'tags' | 'calories' | 'protein_grams' | 'fat_grams' | 'carbohydrate_grams' | 'fiber_grams' | 'nutrition_source'> & { ingredients: Ingredient[]; steps: Step[] }

function check(error: { message: string } | null) { if (error) throw new Error(error.message) }

export async function loadCrew(userId: string) {
  const { data, error } = await supabase.from('crew_members').select('crew_id').eq('player_id', userId).maybeSingle()
  check(error)
  if (!data) return null
  const { data: crew, error: crewError } = await supabase.from('crews').select('id,name').eq('id', data.crew_id).single()
  check(crewError)
  return crew as { id: string; name: string }
}

export async function loadRecipes(crewId: string, userId: string) {
  const recipesRequest = supabase.from('recipe_book_recipes')
    .select('*, ingredients:recipe_book_ingredients(id,position,name,quantity,unit), steps:recipe_book_steps(id,position,instruction)')
    .eq('crew_id', crewId).order('created_at', { ascending: false })
  const favoritesRequest = supabase.from('recipe_book_favorites')
    .select('recipe_id').eq('player_id', userId).eq('crew_id', crewId)
  const [{ data, error }, { data: favorites, error: favoriteError }] = await Promise.all([recipesRequest, favoritesRequest])
  check(error)
  check(favoriteError)
  const recipes = (data || []) as Recipe[]
  for (const recipe of recipes) {
    recipe.ingredients.sort((a, b) => a.position - b.position)
    recipe.steps.sort((a, b) => a.position - b.position)
  }
  const withPhotos = recipes.filter(recipe => recipe.photo_path)
  const photosReady = withPhotos.length
    ? supabase.storage.from('recipe-book').createSignedUrls(withPhotos.map(recipe => recipe.photo_path!), 3600)
      .then(({ data: signed }) => {
        const urls = new Map(signed?.map(item => [item.path, item.signedUrl]))
        return withPhotos.map(recipe => ({ id: recipe.id, url: urls.get(recipe.photo_path!) ?? undefined }))
      })
      .catch(() => [] as { id: string; url?: string }[])
    : Promise.resolve([] as { id: string; url?: string }[])
  return { recipes, favorites: new Set((favorites || []).map(row => row.recipe_id as string)), photosReady }
}

export async function setFavorite(recipe: Recipe, userId: string, favorite: boolean) {
  if (favorite) {
    const { error } = await supabase.from('recipe_book_favorites').insert({ recipe_id: recipe.id, crew_id: recipe.crew_id, player_id: userId })
    check(error)
  } else {
    const { error } = await supabase.from('recipe_book_favorites').delete().eq('recipe_id', recipe.id).eq('player_id', userId)
    check(error)
  }
}

export async function saveRecipe(draft: RecipeDraft, crewId: string, userId: string, existing?: Recipe) {
  if (!userId) throw new Error('Войди в Side Quest.')
  const { data, error } = await supabase.rpc('recipe_book_save', { p_crew_id: crewId, p_id: existing?.id ?? null, p_payload: draft })
  check(error)
  return data as string
}

export async function deleteRecipe(recipe: Recipe) {
  const { error } = await supabase.from('recipe_book_recipes').delete().eq('id', recipe.id).eq('crew_id', recipe.crew_id)
  check(error)
  if (recipe.photo_path) await supabase.storage.from('recipe-book').remove([recipe.photo_path])
}

export async function uploadPhoto(recipe: Recipe, file: File) {
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${recipe.crew_id}/${recipe.id}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('recipe-book').upload(path, file, { contentType: file.type })
  check(error)
  const { error: updateError } = await supabase.from('recipe_book_recipes').update({ photo_path: path }).eq('id', recipe.id)
  if (updateError) { await supabase.storage.from('recipe-book').remove([path]); check(updateError) }
  if (recipe.photo_path) await supabase.storage.from('recipe-book').remove([recipe.photo_path])
}

export async function removePhoto(recipe: Recipe) {
  if (!recipe.photo_path) return
  const { error } = await supabase.from('recipe_book_recipes').update({ photo_path: null }).eq('id', recipe.id)
  check(error)
  await supabase.storage.from('recipe-book').remove([recipe.photo_path])
}
