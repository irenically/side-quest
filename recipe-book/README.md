# Книга рецептов

Раздел Side Quest с общим входом и рецептами команды. Рецепты, ингредиенты, шаги и фотографии доступны только участникам команды через Supabase RLS. Избранное принадлежит отдельному игроку.

Исходная модель данных и формат JSON взяты из книги рецептов Noura. Остальные разделы Noura сюда не перенесены.

Локальная проверка:

```sh
npx tsc -p recipe-book/tsconfig.json
npx vite build recipe-book --base /side-quest/recipe-book/ --outDir ../dist/recipe-book --emptyOutDir
```

Для запуска приложения нужны публичные `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`, общие с Side Quest. Сборка GitHub Pages задаёт их автоматически.
