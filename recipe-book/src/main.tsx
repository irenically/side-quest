import React, { useEffect, useMemo, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { ArrowLeft, Clock3, Heart, Pencil, Plus, Search, Trash2, Upload, Users, UtensilsCrossed } from 'lucide-react'
import { deleteRecipe, loadCrew, loadRecipes, saveRecipe, setFavorite, supabase, uploadPhoto, type Ingredient, type Recipe, type RecipeDraft } from './data'
import { RecipeImporter, parseRecipeJson } from './RecipeImporter'
import './style.css'

const sideQuestUrl = new URL('../', window.location.origin + import.meta.env.BASE_URL).href
document.documentElement.dataset.theme = localStorage.getItem('recipe-book-theme') || 'dark'
const tagNames: Record<string, string> = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус', dessert: 'Десерт', drink: 'Напиток', soup: 'Суп', salad: 'Салат', appetizer: 'Закуска', 'side dish': 'Гарнир', 'main course': 'Основное блюдо', 'meal prep': 'Заготовка еды', vegetarian: 'Вегетарианское', vegan: 'Веганское', 'gluten free': 'Без глютена', 'dairy free': 'Без молочных продуктов', 'high protein': 'Много белка', quick: 'Быстро', healthy: 'Здоровое питание', family: 'Семейное' }
const tagLabel = (tag: string) => tagNames[tag.toLowerCase()] || tag
const unitNames: Record<string, string> = { piece: 'шт.', cup: 'чашка', tbsp: 'ст. л.', tsp: 'ч. л.', fl_oz: 'жидк. унция', pinch: 'щепотка' }
const unitLabel = (unit: string) => unitNames[unit] || unit
const units = ['g','kg','ml','l','piece','cup','tbsp','tsp','fl_oz','oz','lb','pinch']
const number = (value: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value)
const emptyDraft = (): RecipeDraft => ({ title: '', description: '', servings: 2, preparation_minutes: null, tags: [], calories: null, protein_grams: null, fat_grams: null, carbohydrate_grams: null, fiber_grams: null, nutrition_source: null, ingredients: [{ position: 0, name: '', quantity: 1, unit: 'g' }], steps: [{ position: 0, instruction: '' }] })

function RecipeEditor({ recipe, onCancel, onSave }: { recipe?: Recipe; onCancel: () => void; onSave: (draft: RecipeDraft, recipe?: Recipe) => Promise<void> }) {
  const [draft, setDraft] = useState<RecipeDraft>(() => recipe ? { ...recipe, ingredients: recipe.ingredients.map(item => ({ ...item })), steps: recipe.steps.map(item => ({ ...item })) } : emptyDraft())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [json, setJson] = useState('')
  const [tagsText, setTagsText] = useState(recipe?.tags.join(', ') || '')
  const change = <K extends keyof RecipeDraft>(key: K, value: RecipeDraft[K]) => setDraft(current => ({ ...current, [key]: value }))
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError('')
    if (!draft.title.trim() || !draft.ingredients.every(item => item.name.trim() && item.quantity > 0) || !draft.steps.every(item => item.instruction.trim())) { setError('Заполни название, ингредиенты и шаги.'); return }
    const nutrition = [draft.calories, draft.protein_grams, draft.fat_grams, draft.carbohydrate_grams, draft.fiber_grams]
    if (nutrition.some(value => value !== null) && (nutrition.some(value => value === null) || !draft.nutrition_source)) { setError('Укажи все пять значений пищевой ценности и их источник.'); return }
    setBusy(true)
    try { await onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim(), tags: [...new Set(tagsText.split(',').map(tag => tag.trim().toLowerCase()).filter(Boolean))] }, recipe) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось сохранить рецепт.') }
    finally { setBusy(false) }
  }
  return <form className="editor panel" onSubmit={submit}>
    <div className="row between"><h2>{recipe ? 'Редактировать рецепт' : 'Новый рецепт'}</h2><button type="button" className="subtle" onClick={onCancel}>Отмена</button></div>
    {recipe && <details className="json-editor"><summary>Заменить рецепт из JSON</summary><p className="muted">Вставь обновлённый JSON Noura и проверь поля перед сохранением.</p><textarea value={json} onChange={event => setJson(event.target.value)} rows={8} spellCheck={false}/><button type="button" className="subtle" onClick={() => { try { const values = parseRecipeJson(json); if (values.length !== 1) throw new Error('Вставь один рецепт.'); setDraft(values[0]); setTagsText(values[0].tags.join(', ')); setError('') } catch (cause) { setError(cause instanceof Error ? cause.message : 'Неверный JSON.') } }}>Применить JSON</button></details>}
    <label>Название<input required maxLength={160} value={draft.title} onChange={event => change('title', event.target.value)} /></label>
    <label>Описание<textarea maxLength={1000} value={draft.description} onChange={event => change('description', event.target.value)} /></label>
    <div className="form-grid"><label>Порций<input type="number" min="1" max="100" required value={draft.servings} onChange={event => change('servings', Number(event.target.value))} /></label><label>Время, мин<input type="number" min="1" max="1440" value={draft.preparation_minutes ?? ''} onChange={event => change('preparation_minutes', event.target.value ? Number(event.target.value) : null)} /></label></div>
    <label>Метки, через запятую<input value={tagsText} onChange={event => setTagsText(event.target.value)} /></label>
    <h3>Ингредиенты</h3>
    {draft.ingredients.map((item, index) => <div className="ingredient-edit" key={index}><input aria-label={`Ингредиент ${index + 1}`} maxLength={120} value={item.name} onChange={event => change('ingredients', draft.ingredients.map((old, i) => i === index ? { ...old, name: event.target.value } : old))} /><input aria-label="Количество" type="number" min="0.01" step="0.01" value={item.quantity} onChange={event => change('ingredients', draft.ingredients.map((old, i) => i === index ? { ...old, quantity: Number(event.target.value) } : old))} /><select aria-label="Единица" value={item.unit} onChange={event => change('ingredients', draft.ingredients.map((old, i) => i === index ? { ...old, unit: event.target.value } : old))}>{units.map(unit => <option key={unit} value={unit}>{unitLabel(unit)}</option>)}</select><button type="button" className="subtle" disabled={draft.ingredients.length === 1} onClick={() => change('ingredients', draft.ingredients.filter((_, i) => i !== index))}>×</button></div>)}
    <button type="button" className="subtle" onClick={() => change('ingredients', [...draft.ingredients, { position: draft.ingredients.length, name: '', quantity: 1, unit: 'g' }])}>+ Ингредиент</button>
    <h3>Приготовление</h3>
    {draft.steps.map((step, index) => <div className="step-edit" key={index}><span>{index + 1}</span><textarea aria-label={`Шаг ${index + 1}`} maxLength={2000} value={step.instruction} onChange={event => change('steps', draft.steps.map((old, i) => i === index ? { ...old, instruction: event.target.value } : old))} /><button type="button" className="subtle" disabled={draft.steps.length === 1} onClick={() => change('steps', draft.steps.filter((_, i) => i !== index))}>×</button></div>)}
    <button type="button" className="subtle" onClick={() => change('steps', [...draft.steps, { position: draft.steps.length, instruction: '' }])}>+ Шаг</button>
    <h3>Пищевая ценность всего блюда <small>необязательно</small></h3>
    <div className="nutrition-edit">{([['calories','Ккал'],['protein_grams','Белки, г'],['fat_grams','Жиры, г'],['carbohydrate_grams','Углеводы, г'],['fiber_grams','Клетчатка, г']] as const).map(([key,label]) => <label key={key}>{label}<input type="number" min="0" step="0.01" value={draft[key] ?? ''} onChange={event => change(key, event.target.value ? Number(event.target.value) : null)} /></label>)}</div>
    <label>Источник значений<select value={draft.nutrition_source ?? ''} onChange={event => change('nutrition_source', event.target.value || null)}><option value="">Не указан</option><option value="ingredient-derived">По ингредиентам</option><option value="estimated">Оценка</option></select></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить рецепт'}</button>
  </form>
}

function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [crew, setCrew] = useState<{ id: string; name: string } | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [favorites, setFavorites] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [photoImportBusy, setPhotoImportBusy] = useState(false)
  const [photoImportProgress, setPhotoImportProgress] = useState(0)
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => { setUserId(data.session?.user.id || null); setAuthReady(true) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => { setUserId(session?.user.id || null); setAuthReady(true) })
    return () => listener.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!userId) { setCrew(null); setRecipes([]); setFavorites(new Set()); return }
    let active = true
    setLoading(true); setError('')
    loadCrew(userId).then(async nextCrew => ({ nextCrew, result: nextCrew ? await loadRecipes(nextCrew.id, userId) : null }))
      .then(({ nextCrew, result }) => { if (!active) return; setCrew(nextCrew); setRecipes(result?.recipes || []); setFavorites(result?.favorites || new Set()) })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Не удалось открыть книгу рецептов.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [userId])
  async function refresh() { if (!crew || !userId) return; const result = await loadRecipes(crew.id, userId); setRecipes(result.recipes); setFavorites(result.favorites) }
  const tags = useMemo(() => [...new Set(recipes.flatMap(recipe => recipe.tags))].sort(), [recipes])
  const visible = useMemo(() => recipes.filter(recipe => (!tag || recipe.tags.includes(tag)) && (!favoritesOnly || favorites.has(recipe.id)) && (!query.trim() || [recipe.title, recipe.description, ...recipe.tags.map(tagLabel), ...recipe.ingredients.map(item => item.name)].some(value => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))), [recipes, tag, favoritesOnly, favorites, query])
  const selected = recipes.find(recipe => recipe.id === selectedId)
  const editRecipe = editing && editing !== 'new' ? recipes.find(recipe => recipe.id === editing) : undefined
  async function save(draft: RecipeDraft, existing?: Recipe) { if (!crew || !userId) return; const id = await saveRecipe(draft, crew.id, userId, existing); await refresh(); setEditing(null); setSelectedId(id) }
  async function toggleFavorite(recipe: Recipe) { if (!userId) return; const next = !favorites.has(recipe.id); try { await setFavorite(recipe, userId, next); setFavorites(current => { const result = new Set(current); if (next) result.add(recipe.id); else result.delete(recipe.id); return result }) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось изменить избранное.') } }
  async function remove(recipe: Recipe) { if (!window.confirm(`Удалить «${recipe.title}»?`)) return; try { await deleteRecipe(recipe); setSelectedId(null); await refresh() } catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось удалить рецепт.') } }
  async function photo(recipe: Recipe, file?: File) { if (!file) return; if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { setError('Нужно фото JPG, PNG или WebP до 10 МБ.'); return } try { await uploadPhoto(recipe, file); await refresh() } catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось загрузить фото.') } }
  async function importNouraPhotos() {
    setPhotoImportBusy(true); setPhotoImportProgress(0); setError('')
    try {
      for (let start = 0; start < 23; start += 5) {
        const { data, error: importError } = await supabase.functions.invoke('recipe-book-noura-import', { body: { start } })
        if (importError) throw importError
        const failures = (data?.results || []).filter((result: { status: string }) => result.status === 'error')
        if (failures.length) throw new Error(failures.map((result: { message: string }) => result.message).join('; '))
        setPhotoImportProgress(Math.min(start + 5, 23))
      }
      await refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось перенести фотографии.') }
    finally { setPhotoImportBusy(false) }
  }
  return <div className="site"><header><div className="header-inner"><a href={sideQuestUrl} className="brand">← Side Quest</a><span>NOŪRA / КНИГА РЕЦЕПТОВ</span><div className="actions"><button className="theme-button" onClick={() => { const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = next; localStorage.setItem('recipe-book-theme', next) }} aria-label="Переключить тему">◐</button><a href={sideQuestUrl}>К команде</a></div></div></header><main>
    {!authReady || !userId ? <section className="gate panel"><UtensilsCrossed size={40}/><h1>Книга рецептов</h1><p>Войди в Side Quest, чтобы открыть рецепты своей команды.</p><a className="primary" href={sideQuestUrl}>Открыть Side Quest</a></section> : loading ? <p role="status">Загружаем рецепты…</p> : !crew ? <section className="gate panel"><h1>Книга рецептов</h1><p>{error || 'Присоединись к команде в Side Quest.'}</p><a className="primary" href={sideQuestUrl}>Открыть Side Quest</a></section> : <>
    {error && <p className="error" role="alert">{error} <button className="subtle" onClick={() => setError('')}>Закрыть</button></p>}
    {!editing && !selected && !importing && recipes.filter(recipe => recipe.photo_path).length < 23 && <div className="photo-import panel"><div><strong>Фотографии из Noura</strong><p className="muted">Перенесено {recipes.filter(recipe => recipe.photo_path).length} из 23. Кнопка загрузит исходные фото в закрытое хранилище команды.</p></div><button className="primary" disabled={photoImportBusy} onClick={() => void importNouraPhotos()}>{photoImportBusy ? `Загружаем ${photoImportProgress}/23…` : 'Перенести фото'}</button></div>}
    {importing ? <RecipeImporter crewId={crew.id} userId={userId} onCancel={() => setImporting(false)} onComplete={async () => { await refresh(); setImporting(false) }} /> : editing ? <RecipeEditor key={editing} recipe={editRecipe} onCancel={() => setEditing(null)} onSave={save} /> : selected ? <article className="detail"><button className="back subtle" onClick={() => setSelectedId(null)}><ArrowLeft size={17}/> Все рецепты</button>{selected.photo_url ? <img className="hero" src={selected.photo_url} alt=""/> : null}<div className="detail-body"><div className="row between"><div><div className="chips">{selected.tags.map(label => <span className="chip" key={label}>{tagLabel(label)}</span>)}</div><h1>{selected.title}</h1>{selected.description && <p className="muted">{selected.description}</p>}</div><button className="icon-button" aria-label="В избранное" onClick={() => void toggleFavorite(selected)}><Heart fill={favorites.has(selected.id) ? 'currentColor' : 'none'}/></button></div><div className="meta"><span>Добавлено: {selected.author_name || 'Автор неизвестен'}</span><span><Users size={16}/> {selected.servings} порц.</span>{selected.preparation_minutes && <span><Clock3 size={16}/> {selected.preparation_minutes} мин</span>}</div><div className="actions"><button className="subtle" onClick={() => setEditing(selected.id)}><Pencil size={16}/> Редактировать</button><button className="subtle danger" onClick={() => void remove(selected)}><Trash2 size={16}/> Удалить</button><label className="subtle upload"><Upload size={16}/> Фото<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => void photo(selected, event.target.files?.[0])}/></label></div>{selected.calories !== null && <section className="nutrition panel"><h2>Пищевая ценность на порцию</h2><p className="muted">{selected.nutrition_source === 'estimated' ? 'Приблизительно' : 'По ингредиентам'}</p><div className="nutrition-grid">{([['calories','Ккал'],['protein_grams','Белки'],['fat_grams','Жиры'],['carbohydrate_grams','Углеводы'],['fiber_grams','Клетчатка']] as const).map(([key,label]) => <div key={key}><small>{label}</small><strong>{selected[key] === null ? '—' : number(selected[key]! / selected.servings)}{key === 'calories' ? '' : ' г'}</strong></div>)}</div></section>}<div className="detail-grid"><section><h2>Ингредиенты</h2><ul className="ingredients">{selected.ingredients.map((item: Ingredient) => <li key={item.id ?? item.position}><span>{item.name}</span><span>{number(item.quantity)} {unitLabel(item.unit)}</span></li>)}</ul></section><section><h2>Приготовление</h2><ol className="steps">{selected.steps.map((item, index) => <li key={item.id ?? index}><span>{index + 1}</span>{item.instruction}</li>)}</ol></section></div></div></article> : <><div className="page-title"><div><small>ДОМАШНЯЯ КОЛЛЕКЦИЯ · {crew.name}</small><h1>Книга рецептов</h1><p>Любимые блюда вашей команды в одном месте.</p></div><div className="actions"><button className="subtle" onClick={() => setImporting(true)}>Импорт из JSON</button><button className="primary" onClick={() => setEditing('new')}><Plus size={18}/> Добавить рецепт</button></div></div><label className="search"><Search size={19}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Поиск по рецептам, ингредиентам и меткам…" /></label><div className="filters"><button className={favoritesOnly ? 'chip active' : 'chip'} onClick={() => setFavoritesOnly(!favoritesOnly)}>♡ Избранное</button><button className={!tag ? 'chip active' : 'chip'} onClick={() => setTag('')}>Все</button>{tags.map(label => <button key={label} className={tag === label ? 'chip active' : 'chip'} onClick={() => setTag(tag === label ? '' : label)}>{tagLabel(label)}</button>)}</div>{visible.length ? <div className="cards">{visible.map(recipe => <article className="card" key={recipe.id}><button className="card-link" onClick={() => setSelectedId(recipe.id)} aria-label={`Открыть рецепт ${recipe.title}`}></button><div className="card-image">{recipe.photo_url ? <img src={recipe.photo_url} alt="" loading="lazy"/> : <UtensilsCrossed size={38}/>}<button className="favorite icon-button" aria-label={favorites.has(recipe.id) ? 'Убрать из избранного' : 'В избранное'} onClick={() => void toggleFavorite(recipe)}><Heart size={18} fill={favorites.has(recipe.id) ? 'currentColor' : 'none'}/></button></div><div className="card-body"><div className="chips">{recipe.tags.slice(0,2).map(label => <span className="chip" key={label}>{tagLabel(label)}</span>)}</div><h2>{recipe.title}</h2><p>{recipe.description}</p><small>Добавлено: {recipe.author_name || 'Автор неизвестен'}</small><div className="card-meta"><span><Users size={14}/> {recipe.servings}</span>{recipe.preparation_minutes && <span><Clock3 size={14}/> {recipe.preparation_minutes} мин</span>}{recipe.calories !== null && <span>{number(recipe.calories / recipe.servings)} ккал</span>}</div>{recipe.protein_grams !== null && <div className="macros"><span><strong>{number(recipe.protein_grams / recipe.servings)} г</strong>Белки</span><span><strong>{number((recipe.carbohydrate_grams || 0) / recipe.servings)} г</strong>Углеводы</span><span><strong>{number((recipe.fat_grams || 0) / recipe.servings)} г</strong>Жиры</span></div>}</div></article>)}</div> : <div className="empty panel"><h2>Рецепты не найдены</h2><p>Попробуй другой запрос или метку.</p></div>}</>}
    </>}
  </main></div>
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
