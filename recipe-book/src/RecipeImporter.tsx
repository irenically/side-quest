import { useState } from 'react'
import { z } from 'zod'
import { saveRecipe, type RecipeDraft } from './data'

const unit = z.enum(['g','kg','ml','l','piece','cup','tbsp','tsp','fl_oz','oz','lb','pinch'])
const input = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(''),
  servings: z.coerce.number().int().min(1).max(100),
  preparationMinutes: z.coerce.number().int().min(1).max(1440).nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  nutrition: z.object({ calories: z.coerce.number().min(0), proteinGrams: z.coerce.number().min(0), fatGrams: z.coerce.number().min(0), carbohydrateGrams: z.coerce.number().min(0), fiberGrams: z.coerce.number().min(0), source: z.enum(['ingredient-derived','estimated']) }).nullish(),
  ingredients: z.array(z.object({ name: z.string().trim().min(1).max(120), quantity: z.coerce.number().positive(), unit })).min(1).max(100),
  steps: z.array(z.string().trim().min(1).max(2000)).min(1).max(100),
})

const prompt = `Преобразуй рецепт или рецепты в JSON для книги рецептов Noura. Верни только JSON, без Markdown. Для одного рецепта используй объект, для нескольких — массив таких объектов:
{
  "title": "Название",
  "description": "Описание",
  "servings": 4,
  "preparationMinutes": 30,
  "tags": ["dinner"],
  "nutrition": {"calories": 1200, "proteinGrams": 60, "fatGrams": 40, "carbohydrateGrams": 150, "fiberGrams": 20, "source": "estimated"},
  "ingredients": [{"name": "Морковь", "quantity": 300, "unit": "g"}],
  "steps": ["Подготовить ингредиенты.", "Готовить до готовности."]
}
Допустимые единицы: g, kg, ml, l, piece, cup, tbsp, tsp, fl_oz, oz, lb, pinch. Количество больше нуля. Пищевая ценность — для всего блюда. Если данных для неё недостаточно, опусти nutrition. Если время неизвестно, опусти preparationMinutes.`

export function parseRecipeJson(source: string): RecipeDraft[] {
  const raw = source.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const value: unknown = JSON.parse(raw)
  const values = Array.isArray(value) ? value : [value]
  if (!values.length || values.length > 100) throw new Error('Вставь от 1 до 100 рецептов.')
  return values.map((value, index) => {
    const result = input.safeParse(value)
    if (!result.success) throw new Error(`Рецепт ${index + 1}: ${result.error.issues[0]?.message || 'Проверь данные.'}`)
    const recipe = result.data
    return {
      title: recipe.title, description: recipe.description, servings: recipe.servings,
      preparation_minutes: recipe.preparationMinutes ?? null, tags: recipe.tags.map(tag => tag.toLowerCase()),
      calories: recipe.nutrition?.calories ?? null, protein_grams: recipe.nutrition?.proteinGrams ?? null,
      fat_grams: recipe.nutrition?.fatGrams ?? null, carbohydrate_grams: recipe.nutrition?.carbohydrateGrams ?? null,
      fiber_grams: recipe.nutrition?.fiberGrams ?? null, nutrition_source: recipe.nutrition?.source ?? null,
      ingredients: recipe.ingredients.map((item, position) => ({ ...item, position })),
      steps: recipe.steps.map((instruction, position) => ({ instruction, position })),
    }
  })
}

export function RecipeImporter({ crewId, userId, onCancel, onComplete }: { crewId: string; userId: string; onCancel: () => void; onComplete: () => Promise<void> }) {
  const [source, setSource] = useState('')
  const [recipes, setRecipes] = useState<RecipeDraft[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function preview() { try { setRecipes(parseRecipeJson(source)); setError('') } catch (cause) { setRecipes([]); setError(cause instanceof Error ? cause.message : 'Неверный JSON.') } }
  async function saveAll() {
    setBusy(true); setError('')
    const remaining = [...recipes]
    try { while (remaining.length) { await saveRecipe(remaining[0], crewId, userId); remaining.shift(); setRecipes([...remaining]) } await onComplete() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось сохранить рецепты. Проверь список перед повтором.') }
    finally { setBusy(false) }
  }
  return <section className="editor panel importer"><div className="row between"><h2>Импорт рецептов из JSON</h2><button className="subtle" onClick={onCancel}>Отмена</button></div><p className="muted">Формат Noura сохранён: можно добавить один рецепт или коллекцию.</p><details><summary>Промпт для ChatGPT</summary><textarea readOnly value={prompt} rows={8}/><button className="subtle" onClick={() => void navigator.clipboard.writeText(prompt)}>Скопировать промпт</button></details><label>JSON рецептов<textarea value={source} onChange={event => { setSource(event.target.value); setRecipes([]) }} rows={12} spellCheck={false} placeholder='[{ "title": "...", "ingredients": [...], "steps": [...] }]'/></label><button className="subtle" onClick={preview} disabled={!source.trim()}>Проверить и посмотреть</button>{recipes.length > 0 && <div className="import-preview"><h3>Готово к сохранению: {recipes.length}</h3>{recipes.map((recipe, index) => <p key={index}>{index + 1}. {recipe.title} · {recipe.ingredients.length} ингредиентов · {recipe.steps.length} шагов</p>)}<button className="primary" disabled={busy} onClick={() => void saveAll()}>{busy ? 'Сохраняем…' : `Сохранить ${recipes.length}`}</button></div>}{error && <p className="error" role="alert">{error}</p>}</section>
}
